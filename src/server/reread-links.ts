/**
 * Reading old links again (design section 5, Dish details): dishes saved
 * before a page's other properties were kept get their page read once more,
 * for its details. Run by hand with `pnpm db:reread-links`; nothing in the
 * app calls this.
 *
 * It goes gently, since the pages are other people's sites: one request at a
 * time, a long gap between two requests to the same site, each site's
 * robots.txt first, no second try, and a site that says to slow down or go
 * away is left alone for the rest of the run. What was tried is kept beside
 * the database, so no page is read twice across runs either.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { detailProperties, storedDetails, withDetails } from '../shared/details';
import { hasRecipeText, recipeExtras, withExtras } from '../shared/recipe';
import {
  RECIPE_DETAIL_KEYS,
  Recipe,
  type JsonValue,
  type LinkPreview,
  type RecipeDetailKey,
} from '../shared/types';
import type { Db } from './db/client';
import { dish } from './db/schema';
import { FetchRefused } from './fetch-guard';
import { fetchRobots, robotsChecker, type RobotsPolicy } from './robots';

/** The least time between two requests to one site, and the most that is added at random. */
export const SITE_GAP_MS = 20_000;
export const SITE_JITTER_MS = 10_000;
/** A site that fails this many times running gets no more requests in the run. */
export const FAILS_BEFORE_STOPPING = 2;
/** Answers that mean "slow down" or "go away": the site is left alone for the rest of the run. */
const TURNED_AWAY = new Set([401, 403, 429, 503]);

export const STATE_FILE = 'reread-links.json';

/**
 * How a try ended. `filled`, `nothing` (the page was read and had nothing the
 * dish lacked) and `gone` (the dish changed meanwhile) are final. `robots`
 * (the site asks robots not to read it) and `failed` are tried again only
 * with `--retry`. `turned-away` is left for another run.
 */
export type Outcome = 'filled' | 'nothing' | 'gone' | 'robots' | 'failed' | 'turned-away';

export interface Tried {
  url: string;
  at: string;
  outcome: Outcome;
}
/** What has been tried, by dish id. */
export type RereadState = Record<string, Tried>;

export function readState(dataDir: string): RereadState {
  const file = join(dataDir, STATE_FILE);
  if (!existsSync(file)) return {};
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as RereadState;
  } catch {
    return {};
  }
}

export function writeState(dataDir: string, state: RereadState): void {
  const file = join(dataDir, STATE_FILE);
  writeFileSync(`${file}.tmp`, JSON.stringify(state, null, 2) + '\n');
  renameSync(`${file}.tmp`, file);
}

// ---------------------------------------------------------------------------
// Which dishes

export interface Candidate {
  id: string;
  name: string;
  url: string;
  /** The link's host without a leading "www.": what "the same site" means here. */
  site: string;
}

function siteOf(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** A recipe's properties that only a page gives: its other properties, the details aside. */
function pageProperties(recipe: Recipe | null): Record<string, JsonValue> {
  const details: readonly string[] = RECIPE_DETAIL_KEYS;
  return Object.fromEntries(
    Object.entries(recipe ? recipeExtras(recipe) : {}).filter(([key]) => !details.includes(key)),
  );
}

/**
 * The dishes whose page is worth reading again, the sites taking turns: those
 * with a link whose recipe holds none of a page's other properties, and that
 * were not already tried (see `Outcome` for which tries may be repeated).
 */
export function candidates(
  dishes: { id: string; name: string; linkUrl: string | null; recipe: Recipe | null }[],
  state: RereadState,
  opts: { retry?: boolean; site?: string; limit?: number } = {},
): Candidate[] {
  const bySite = new Map<string, Candidate[]>();
  const wanted = opts.site?.toLowerCase().replace(/^www\./, '');
  for (const d of [...dishes].sort((a, b) => a.name.localeCompare(b.name))) {
    const url = d.linkUrl?.trim();
    const site = url ? siteOf(url) : null;
    if (!url || !site || (wanted && site !== wanted)) continue;
    if (Object.keys(pageProperties(d.recipe)).length > 0) continue;
    const tried = state[d.id];
    if (tried && tried.url === url) {
      const again =
        tried.outcome === 'turned-away' ||
        (opts.retry && (tried.outcome === 'failed' || tried.outcome === 'robots'));
      if (!again) continue;
    }
    bySite.set(site, [...(bySite.get(site) ?? []), { id: d.id, name: d.name, url, site }]);
  }
  // One from each site in turn, so the gaps between a site's requests overlap.
  const out: Candidate[] = [];
  const queues = [...bySite.values()];
  for (let round = 0; queues.some((q) => q.length > round); round++) {
    for (const q of queues) {
      const next = q[round];
      if (next) out.push(next);
    }
  }
  return opts.limit !== undefined ? out.slice(0, opts.limit) : out;
}

/** About how long reading these takes: the busiest site sets it. */
export function estimateMs(list: Candidate[], gapMs = SITE_GAP_MS, jitterMs = SITE_JITTER_MS) {
  const perSite = new Map<string, number>();
  for (const c of list) perSite.set(c.site, (perSite.get(c.site) ?? 0) + 1);
  const busiest = Math.max(0, ...perSite.values());
  // A site's robots.txt is a request too, so its first page waits a gap as well.
  return busiest * (gapMs + jitterMs / 2) + list.length * 2_000;
}

// ---------------------------------------------------------------------------
// What a page gives a dish

const DETAIL_NAMES: [keyof ReturnType<typeof storedDetails>, string][] = [
  ['course', 'course'],
  ['cuisine', 'cuisine'],
  ['method', 'method'],
  ['diets', 'diets'],
  ['totalMinutes', 'total time'],
  ['handsOnMinutes', 'hands-on time'],
  ['author', 'author'],
  ['description', 'description'],
];

/**
 * A dish's recipe with what its page gives it: the page's details where the
 * dish has none stored, and, for a dish with recipe text, the page's other
 * properties. Its yield, ingredients and steps are never touched, and a dish
 * without recipe text gets no recipe text. `gained` names what is new, and is
 * empty when the page had nothing the dish lacked.
 */
export function withPageProperties(
  recipe: Recipe | null,
  page: Recipe,
): { recipe: Recipe | null; gained: string[] } {
  const have = detailProperties(recipe);
  const details: Partial<Record<RecipeDetailKey, JsonValue>> = {
    ...detailProperties(page),
    ...have,
  };
  const others = hasRecipeText(recipe) ? pageProperties(page) : {};
  const detailsOnly = withDetails(recipe, details);
  let next = hasRecipeText(recipe)
    ? withDetails(withExtras(recipe, { ...pageProperties(recipe), ...others }), details)
    : detailsOnly;
  // Should the two together be over the limit, the details matter more.
  if (next && !Recipe.safeParse(next).success) next = detailsOnly;

  const before = storedDetails(recipe);
  const after = storedDetails(next);
  const gained = DETAIL_NAMES.filter(
    ([key]) => before[key] === undefined && after[key] !== undefined,
  ).map(([, name]) => name);
  if (next === detailsOnly ? false : Object.keys(others).length > 0)
    gained.push('other properties');
  return gained.length > 0 ? { recipe: next, gained } : { recipe, gained };
}

/**
 * Write what the page gives to the dish, reading the dish again first so an
 * edit made during the run is kept. Returns what it gained, or null when the
 * dish is gone, has another link now, or was imported meanwhile.
 */
export function applyPage(db: Db, c: Candidate, page: Recipe, now: string): string[] | null {
  return db.transaction((tx) => {
    const row = tx.select().from(dish).where(eq(dish.id, c.id)).get();
    if (!row || row.linkUrl?.trim() !== c.url) return null;
    if (Object.keys(pageProperties(row.recipe)).length > 0) return null;
    const { recipe, gained } = withPageProperties(row.recipe, page);
    if (gained.length > 0) {
      tx.update(dish).set({ recipe, updatedAt: now }).where(eq(dish.id, c.id)).run();
    }
    return gained;
  });
}

// ---------------------------------------------------------------------------
// The run

export interface RereadDeps {
  /** Fetch a page and read its preview; throws `FetchRefused` when it cannot be fetched. */
  readPage: (url: string) => Promise<LinkPreview>;
  /** Replaces reading a site's robots.txt (`origin` like "https://example.com"). */
  fetchRobots?: (origin: string) => Promise<RobotsPolicy>;
  /** Write what a page gave; what the dish gained, or null when the dish changed meanwhile. */
  apply: (c: Candidate, page: Recipe) => string[] | null;
  /** Called after every try, so an interrupted run loses nothing. */
  record: (c: Candidate, outcome: Outcome) => void;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  random?: () => number;
  log?: (line: string) => void;
  gapMs?: number;
  jitterMs?: number;
}

export interface RereadSummary {
  counts: Record<Outcome, number>;
  /** Not reached, because their site was left alone: for another run. */
  left: Candidate[];
  /** Sites that got no more requests, and why. */
  stopped: Map<string, string>;
}

/** Read each candidate's page, one at a time, and give its dish what the page has. */
export async function rereadLinks(list: Candidate[], deps: RereadDeps): Promise<RereadSummary> {
  const gapMs = deps.gapMs ?? SITE_GAP_MS;
  const jitterMs = deps.jitterMs ?? SITE_JITTER_MS;
  const random = deps.random ?? Math.random;
  const log = deps.log ?? (() => {});

  // Reading a site's robots.txt is a request to it, so it counts for the gap.
  let robotsReads = 0;
  const allows = robotsChecker((origin) => {
    robotsReads++;
    return (deps.fetchRobots ?? fetchRobots)(origin);
  });

  const counts: Record<Outcome, number> = {
    filled: 0,
    nothing: 0,
    gone: 0,
    robots: 0,
    failed: 0,
    'turned-away': 0,
  };
  const nextAt = new Map<string, number>();
  const failsRunning = new Map<string, number>();
  const stopped = new Map<string, string>();
  const left: Candidate[] = [];
  const touched = (site: string) => nextAt.set(site, deps.now() + gapMs + random() * jitterMs);
  const done = (c: Candidate, outcome: Outcome, said: string) => {
    counts[outcome]++;
    deps.record(c, outcome);
    log(`  ${c.name} (${c.site}): ${said}`);
  };

  const queue = [...list];
  while (queue.length > 0) {
    // The next candidate is the one whose site may be asked soonest.
    let at = 0;
    for (let i = 1; i < queue.length; i++) {
      if ((nextAt.get(queue[i]!.site) ?? 0) < (nextAt.get(queue[at]!.site) ?? 0)) at = i;
    }
    const c = queue.splice(at, 1)[0]!;
    if (stopped.has(c.site)) {
      left.push(c);
      continue;
    }
    const wait = (nextAt.get(c.site) ?? 0) - deps.now();
    if (wait > 0) await deps.sleep(wait);

    const readsBefore = robotsReads;
    const allowed = await allows(c.url);
    const robotsRead = robotsReads > readsBefore;
    if (robotsRead) touched(c.site);
    if (!allowed) {
      done(c, 'robots', 'robots.txt asks that it not be read');
      continue;
    }
    if (robotsRead) {
      // Its page waits its turn like any second request to the site, ahead of the site's others.
      queue.unshift(c);
      continue;
    }

    try {
      const preview = await deps.readPage(c.url);
      touched(c.site);
      failsRunning.set(c.site, 0);
      const gained = preview.recipe ? deps.apply(c, preview.recipe) : [];
      if (gained === null) done(c, 'gone', 'changed while this ran; left as it is');
      else if (gained.length === 0) {
        done(c, 'nothing', preview.recipe ? 'nothing it lacked' : 'no recipe data on the page');
      } else done(c, 'filled', gained.join(', '));
    } catch (e) {
      touched(c.site);
      const status = e instanceof FetchRefused ? e.status : undefined;
      const why = e instanceof FetchRefused ? (status ?? e.reason) : (e as Error).message;
      if (status !== undefined && TURNED_AWAY.has(status)) {
        stopped.set(c.site, `answered ${status}`);
        done(c, 'turned-away', `the site answered ${status}; leaving it alone`);
        continue;
      }
      done(c, 'failed', `could not be read (${why})`);
      const fails = (failsRunning.get(c.site) ?? 0) + 1;
      failsRunning.set(c.site, fails);
      if (fails >= FAILS_BEFORE_STOPPING) stopped.set(c.site, `failed ${fails} times running`);
    }
  }
  return { counts, left, stopped };
}
