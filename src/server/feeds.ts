/**
 * Recipe feeds (design section 5, Discover, and section 9, Recipe feeds).
 *
 * At startup and every 6 hours, one run at a time, the server reads each
 * source's feed (shared/sources.ts), stores any item it has not seen as a
 * `feed_item` row, and reads each new item's page once with the link preview,
 * keeping only its name and image for the card (the recipe is read again when
 * someone saves it, design 6.9). Only items whose page has recipe data are
 * ever shown, so roundups, articles and pages the server cannot read drop out
 * without rules for each site. These reads are the server's own, so they
 * honour each site's robots.txt (robots.ts).
 *
 * Feeds are parsed here, by hand, like recipe markup in markup.ts: RSS 2.0
 * `<item>`s and Atom `<entry>`s, for link, title, date and image. Every fetch
 * goes through the safe outbound fetch (fetch-guard.ts).
 */
import { and, desc, eq, gte, isNull, or } from 'drizzle-orm';
import { attributes, decodeEntities } from '../shared/html';
import { cleanFeedLink, DISCOVER_DAYS, siteKey } from '../shared/rules';
import { RECIPE_SOURCES, type RecipeSource } from '../shared/sources';
import type { Db } from './db/client';
import { feedItem } from './db/schema';
import { safeFetch } from './fetch-guard';
import { decodeBody, dishName, readLinkPreview } from './link-preview';
import { timeLimited } from './time-limit';
import type { PhotoStore } from './photos';
import { robotsChecker, type RobotsPolicy } from './robots';
import { ensureSiteIcon } from './site-icons';

export const FEED_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const MAX_FEED_BYTES = 5 * 1024 * 1024;
/** Pages read per source per run; the rest wait for the next run. */
export const PAGES_PER_RUN = 10;
/** A page that could not be fetched is tried again on later runs for this long. */
export const RETRY_PAGES_FOR_MS = 24 * 60 * 60 * 1000;

const FEED_TYPES = new Set([
  'application/rss+xml',
  'application/atom+xml',
  'application/xml',
  'text/xml',
]);

// ---------------------------------------------------------------------------
// Parsing

export interface FeedEntry {
  /** Absolute http(s) link, as the feed gives it (not yet cleaned). */
  link: string;
  /** Plain text. */
  title: string;
  /** ISO timestamp, or null when the feed gives no readable date. */
  publishedAt: string | null;
  imageUrl: string | null;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * An element's content as text: CDATA sections kept as they are, everything
 * else entity-decoded. For HTML fields (`content:encoded`) this is the HTML.
 */
function textOf(raw: string): string {
  let out = '';
  let last = 0;
  for (const m of raw.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)) {
    out += decodeEntities(raw.slice(last, m.index));
    out += m[1];
    last = m.index! + m[0].length;
  }
  return out + decodeEntities(raw.slice(last));
}

/** The content of the first element named one of `names` (with their prefixes). */
function element(block: string, names: string[]): string | null {
  for (const name of names) {
    const n = escapeRe(name);
    const m = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}\\s*>`, 'i').exec(block);
    if (m) return m[1]!;
  }
  return null;
}

/** The attributes of every empty or open tag named `name` in the block. */
function tags(block: string, name: string): Map<string, string>[] {
  const re = new RegExp(`<${escapeRe(name)}\\b((?:[^>"']|"[^"]*"|'[^']*')*)>`, 'gi');
  return [...block.matchAll(re)].map((m) => attributes(m[1]!.replace(/\/$/, '')));
}

function absolute(raw: string | null | undefined, base: URL): string | null {
  if (!raw?.trim()) return null;
  try {
    const url = new URL(decodeEntities(raw.trim()), base);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

const plain = (html: string) =>
  decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

function dateOf(block: string): string | null {
  const raw = element(block, ['pubDate', 'published', 'updated', 'dc:date']);
  if (!raw) return null;
  const t = Date.parse(textOf(raw).trim());
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

function linkOf(block: string, base: URL): string | null {
  // RSS: <link>https://…</link>. Atom: <link href="…" rel="alternate"/>.
  const rss = /<link>([\s\S]*?)<\/link\s*>/i.exec(block);
  if (rss) return absolute(textOf(rss[1]!), base);
  for (const attrs of tags(block, 'link')) {
    const rel = (attrs.get('rel') ?? 'alternate').toLowerCase();
    if (rel === 'alternate' && attrs.get('href')) return absolute(attrs.get('href'), base);
  }
  return null;
}

function imageOf(block: string, base: URL): string | null {
  const isImage = (attrs: Map<string, string>) => {
    const type = (attrs.get('type') ?? '').toLowerCase();
    const medium = (attrs.get('medium') ?? '').toLowerCase();
    return medium ? medium === 'image' : !type || type.startsWith('image/');
  };
  for (const attrs of tags(block, 'media:content')) {
    if (isImage(attrs)) {
      const url = absolute(attrs.get('url'), base);
      if (url) return url;
    }
  }
  for (const attrs of tags(block, 'media:thumbnail')) {
    const url = absolute(attrs.get('url'), base);
    if (url) return url;
  }
  for (const attrs of tags(block, 'enclosure')) {
    if ((attrs.get('type') ?? '').toLowerCase().startsWith('image/')) {
      const url = absolute(attrs.get('url'), base);
      if (url) return url;
    }
  }
  const html = element(block, ['content:encoded', 'content', 'description', 'summary']);
  if (html) {
    const img = tags(textOf(html), 'img')[0];
    const url = absolute(img?.get('src'), base);
    if (url) return url;
  }
  return null;
}

/** The entries of an RSS 2.0 or Atom feed. Entries without a usable link are skipped. */
export function parseFeed(xml: string, feedUrl: URL): FeedEntry[] {
  const text = xml.replace(/<!--[\s\S]*?-->/g, '');
  const entries: FeedEntry[] = [];
  for (const m of text.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
    const block = m[2]!;
    const link = linkOf(block, feedUrl);
    if (!link) continue;
    const rawTitle = element(block, ['title']);
    entries.push({
      link,
      title: rawTitle ? plain(textOf(rawTitle)) : '',
      publishedAt: dateOf(block),
      imageUrl: imageOf(block, feedUrl),
    });
  }
  return entries;
}

// ---------------------------------------------------------------------------
// Runs

export interface FeedDeps {
  db: Db;
  photos: PhotoStore;
  householdId: string;
  /** Current time as an ISO timestamp. */
  now: () => string;
  newId: () => string;
  /** Default: every source in shared/sources.ts. */
  sources?: readonly RecipeSource[];
  log?: (msg: string) => void;
  /** Replaces the site icon search in tests. */
  findSiteIcon?: (link: string) => Promise<Buffer | null>;
  /** Replaces reading a site's robots.txt (`origin` like "https://example.com"). */
  fetchRobots?: (origin: string) => Promise<RobotsPolicy>;
}

type Allows = (url: string) => Promise<boolean>;

export interface RunResult {
  /** New items stored. */
  added: number;
  /** Pages read (successfully or not). */
  checked: number;
  /** Sources whose feed could not be read, or that robots.txt keeps out. */
  failed: string[];
}

async function readFeed(source: RecipeSource): Promise<FeedEntry[]> {
  const res = await safeFetch(source.feed, {
    maxBytes: MAX_FEED_BYTES,
    accept: (type) => FEED_TYPES.has(type),
  });
  const xml = decodeBody(res.body, res.charset);
  return timeLimited(() => parseFeed(xml, res.url));
}

/** Store the feed's items that are not stored yet. Returns how many were new. */
function storeEntries(deps: FeedDeps, source: RecipeSource, entries: FeedEntry[]): number {
  const { db, householdId } = deps;
  let added = 0;
  const seenAt = deps.now();
  for (const entry of entries) {
    const url = cleanFeedLink(entry.link);
    if (!url) continue;
    if (source.paths && !source.paths.test(new URL(url).pathname)) continue;
    const host = siteKey(url) ?? '';
    const result = db
      .insert(feedItem)
      .values({
        id: deps.newId(),
        householdId,
        source: source.key,
        url,
        // Trimmed like a dish name (design 6.9), in case no page name is found.
        feedTitle: entry.title ? dishName(entry.title, source.name, host) : '',
        feedImageUrl: entry.imageUrl,
        publishedAt: entry.publishedAt,
        firstSeenAt: seenAt,
        checkedAt: null,
        hasRecipe: false,
        preview: null,
        hiddenAt: null,
      })
      .onConflictDoNothing({ target: [feedItem.householdId, feedItem.url] })
      .run();
    added += result.changes;
  }
  return added;
}

/**
 * Read the pages of the source's items that need it: never tried, or failed
 * during their first day. Only items that could still be shown (published
 * within DISCOVER_DAYS) are read, newest first, at most PAGES_PER_RUN.
 */
async function checkPages(deps: FeedDeps, source: RecipeSource, allows: Allows): Promise<number> {
  const { db, householdId } = deps;
  const now = Date.parse(deps.now());
  const showable = new Date(now - DISCOVER_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const retrySince = new Date(now - RETRY_PAGES_FOR_MS).toISOString();
  const todo = db
    .select()
    .from(feedItem)
    .where(
      and(
        eq(feedItem.householdId, householdId),
        eq(feedItem.source, source.key),
        or(
          isNull(feedItem.checkedAt),
          and(isNull(feedItem.preview), gte(feedItem.firstSeenAt, retrySince)),
        ),
      ),
    )
    .orderBy(desc(feedItem.publishedAt), desc(feedItem.firstSeenAt))
    .all()
    .filter((f) => (f.publishedAt ?? f.firstSeenAt) >= showable)
    .slice(0, PAGES_PER_RUN);

  for (const item of todo) {
    if (!(await allows(item.url))) {
      // Like a page that could not be fetched: not shown, and tried again
      // during its first day in case the site changes its mind.
      db.update(feedItem).set({ checkedAt: deps.now() }).where(eq(feedItem.id, item.id)).run();
      deps.log?.(`  ${source.name}: robots.txt disallows ${item.url}`);
      continue;
    }
    try {
      const preview = await readLinkPreview(item.url);
      // Only what the card needs; the recipe is read again on Save.
      db.update(feedItem)
        .set({
          checkedAt: deps.now(),
          preview: { title: preview.title, imageUrl: preview.imageUrl },
          hasRecipe: preview.recipe != null,
        })
        .where(eq(feedItem.id, item.id))
        .run();
    } catch (e) {
      // Tried: `preview` stays null, so it is tried again during its first day.
      db.update(feedItem).set({ checkedAt: deps.now() }).where(eq(feedItem.id, item.id)).run();
      deps.log?.(`  ${source.name}: could not read ${item.url}: ${(e as Error).message}`);
    }
  }
  return todo.length;
}

/** One run over every source. Never throws; a failed source is logged and skipped. */
export async function runFeeds(deps: FeedDeps): Promise<RunResult> {
  const result: RunResult = { added: 0, checked: 0, failed: [] };
  const allows = robotsChecker(deps.fetchRobots);
  for (const source of deps.sources ?? RECIPE_SOURCES) {
    try {
      if (await allows(source.feed)) {
        const entries = await readFeed(source);
        result.added += storeEntries(deps, source, entries);
      } else {
        result.failed.push(source.key);
        deps.log?.(`  ${source.name}: robots.txt disallows the feed`);
      }
    } catch (e) {
      result.failed.push(source.key);
      deps.log?.(`  ${source.name}: could not read the feed: ${(e as Error).message}`);
      // Pages already stored may still be waiting; carry on to them.
    }
    try {
      result.checked += await checkPages(deps, source, allows);
    } catch (e) {
      deps.log?.(`  ${source.name}: could not read its recipes: ${(e as Error).message}`);
    }
    // The source's icon, for the badge on its cards (design section 5, Site icons).
    await ensureSiteIcon(
      {
        db: deps.db,
        photos: deps.photos,
        householdId: deps.householdId,
        now: deps.now,
        newId: deps.newId,
        find: deps.findSiteIcon,
      },
      source.site,
    );
  }
  return result;
}

/**
 * Run now and every FEED_INTERVAL_MS, one run at a time (a run still going
 * when the next is due makes that one skip). Returns a stop function.
 */
export function startFeedRuns(deps: FeedDeps, intervalMs = FEED_INTERVAL_MS): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const r = await runFeeds(deps);
      deps.log?.(
        `Recipe feeds: ${r.added} new, ${r.checked} pages read` +
          (r.failed.length ? `, failed: ${r.failed.join(', ')}` : '') +
          '.',
      );
    } finally {
      running = false;
    }
  };
  void tick();
  const timer = setInterval(() => void tick(), intervalMs);
  return () => clearInterval(timer);
}
