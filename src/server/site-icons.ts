/**
 * Site icons (design section 5 and 9, "Site icons"): the favicon of each
 * website the household's dish links point to, stored once per site.
 *
 *   ensureSiteIcon   on dish save: look for the icon of a site not seen yet
 *                    (or one without an icon, at most once a week)
 *   backfillSiteIcons at startup: every linked site with no row yet
 *   findSiteIcon     the search: the page's icon links, then /favicon.ico
 *   iconPng          any icon we can read (PNG, JPEG, GIF, WebP, ICO) as a 64×64 PNG
 *
 * Every fetch goes through the safe outbound fetch. Nothing here throws to
 * the caller: a site without a usable icon simply gets none.
 */
import { and, eq, isNotNull } from 'drizzle-orm';
import sharp from 'sharp';
import { attributes, decodeEntities } from '../shared/html';
import { siteKey } from '../shared/rules';
import type { Db } from './db/client';
import { dish, site } from './db/schema';
import { isAcceptedImageType, safeFetch } from './fetch-guard';
import { timeLimited } from './time-limit';
import type { PhotoStore } from './photos';

/** The whole search gives up after this long. */
export const ICON_SEARCH_MS = 5_000;
/** Largest icon file read. */
export const MAX_ICON_BYTES = 1024 * 1024;
/** Only the start of the page is read: icon links are in its head. */
const MAX_PAGE_BYTES = 512 * 1024;
/** Icons are stored at this size (square, padded with transparency). */
export const ICON_SIZE = 64;
/** A site with no icon is looked at again after this long. */
export const RETRY_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
/** At most this many icon files are tried for one site. */
const MAX_CANDIDATES = 4;

const HTML_TYPES = new Set(['', 'text/html', 'application/xhtml+xml']);

// ---------------------------------------------------------------------------
// Finding candidates

/**
 * The icon URLs a page declares, best first: `rel` icon, shortcut icon and
 * apple-touch-icon links, largest declared size first (an apple touch icon
 * with no size counts as 180px, a plain icon as 32px). SVG icons are skipped.
 */
export function iconLinks(html: string, pageUrl: URL): string[] {
  const text = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[\s\S]*?<\/script\s*>/gi, '');
  let base = pageUrl;
  const baseTag = /<base\b((?:[^>"']|"[^"]*"|'[^']*')*)>/i.exec(text);
  const baseHref = baseTag ? attributes(baseTag[1]!).get('href') : undefined;
  if (baseHref) {
    try {
      base = new URL(decodeEntities(baseHref), pageUrl);
    } catch {
      // Keep the page URL.
    }
  }
  const found: { url: string; size: number; order: number }[] = [];
  for (const m of text.matchAll(/<link\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)) {
    const attrs = attributes(m[1]!);
    const rel = (attrs.get('rel') ?? '').toLowerCase().split(/\s+/);
    const touch = rel.includes('apple-touch-icon') || rel.includes('apple-touch-icon-precomposed');
    if (!touch && !rel.includes('icon')) continue;
    const href = attrs.get('href');
    if (!href) continue;
    let url: URL;
    try {
      url = new URL(decodeEntities(href.trim()), base);
    } catch {
      continue;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
    const type = (attrs.get('type') ?? '').trim().toLowerCase();
    if (type === 'image/svg+xml' || /\.svg$/i.test(url.pathname)) continue;
    const sizes = (attrs.get('sizes') ?? '').toLowerCase();
    if (sizes.trim() === 'any') continue; // "any" is a scalable (SVG) icon
    const declared = [...sizes.matchAll(/(\d+)x(\d+)/g)].map((s) => Number(s[1]));
    const size = declared.length > 0 ? Math.max(...declared) : touch ? 180 : 32;
    if (!found.some((f) => f.url === url.href)) {
      found.push({ url: url.href, size, order: found.length });
    }
  }
  return found.sort((a, b) => b.size - a.size || a.order - b.order).map((f) => f.url);
}

// ---------------------------------------------------------------------------
// Decoding

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];
const startsWith = (b: Uint8Array, magic: number[], at = 0) =>
  magic.every((x, i) => b[at + i] === x);

/** An encoded image, or RGBA pixels with their size (`raw`). */
interface SharpInput {
  data: Uint8Array;
  raw?: { width: number; height: number; channels: 4 };
}

/** One 24- or 32-bit bitmap image from an ICO file, as RGBA pixels. */
function icoBitmap(b: Uint8Array, at: number, size: number): SharpInput | null {
  const view = new DataView(b.buffer, b.byteOffset + at, size);
  if (size < 40) return null;
  const headerSize = view.getUint32(0, true);
  const width = view.getInt32(4, true);
  const height = Math.abs(view.getInt32(8, true)) / 2; // image plus AND mask
  const bpp = view.getUint16(14, true);
  const compression = view.getUint32(16, true);
  if (compression !== 0 || (bpp !== 32 && bpp !== 24) || width <= 0 || width > 256) return null;
  if (height <= 0 || height > 256) return null;
  const stride = Math.ceil((width * bpp) / 32) * 4;
  const maskStride = Math.ceil(width / 32) * 4;
  const pixels = headerSize;
  const mask = pixels + stride * height;
  if (mask > size) return null;
  const hasMask = mask + maskStride * height <= size;
  if (bpp === 24 && !hasMask) return null;
  const out = new Uint8Array(width * height * 4);
  let anyAlpha = false;
  for (let y = 0; y < height; y++) {
    const row = pixels + (height - 1 - y) * stride; // rows are stored bottom-up
    for (let x = 0; x < width; x++) {
      const p = row + x * (bpp / 8);
      const o = (y * width + x) * 4;
      out[o] = view.getUint8(p + 2);
      out[o + 1] = view.getUint8(p + 1);
      out[o + 2] = view.getUint8(p);
      out[o + 3] = bpp === 32 ? view.getUint8(p + 3) : 255;
      if (bpp === 32 && out[o + 3]! > 0) anyAlpha = true;
    }
  }
  // 24-bit images, and 32-bit ones with an empty alpha channel, use the AND mask.
  if ((bpp === 24 || !anyAlpha) && hasMask) {
    for (let y = 0; y < height; y++) {
      const row = mask + (height - 1 - y) * maskStride;
      for (let x = 0; x < width; x++) {
        const transparent = (view.getUint8(row + (x >> 3)) >> (7 - (x & 7))) & 1;
        out[(y * width + x) * 4 + 3] = transparent ? 0 : 255;
      }
    }
  } else if (!anyAlpha) {
    for (let i = 3; i < out.length; i += 4) out[i] = 255;
  }
  return { data: out, raw: { width, height, channels: 4 } };
}

/** The largest image in an ICO file that we can read, or null. */
function icoImage(b: Uint8Array): SharpInput | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const count = view.getUint16(4, true);
  const entries: { width: number; bpp: number; size: number; offset: number }[] = [];
  for (let i = 0; i < count; i++) {
    const e = 6 + i * 16;
    if (e + 16 > b.byteLength) break;
    const size = view.getUint32(e + 8, true);
    const offset = view.getUint32(e + 12, true);
    if (size === 0 || offset + size > b.byteLength) continue;
    entries.push({ width: b[e]! || 256, bpp: view.getUint16(e + 6, true), size, offset });
  }
  entries.sort((a, z) => z.width - a.width || z.bpp - a.bpp);
  for (const e of entries) {
    const data = b.subarray(e.offset, e.offset + e.size);
    if (startsWith(data, PNG_MAGIC)) return { data };
    const bitmap = icoBitmap(b, e.offset, e.size);
    if (bitmap) return bitmap;
  }
  return null;
}

/**
 * An icon file as the stored 64×64 PNG, or null when it is not an image we
 * can read. ICO files give their largest image (PNG, or a 24- or 32-bit bitmap).
 */
export async function iconPng(bytes: Uint8Array): Promise<Buffer | null> {
  try {
    const isIco = bytes.byteLength >= 6 && startsWith(bytes, [0, 0, 1, 0]);
    const input: SharpInput | null = isIco ? icoImage(bytes) : { data: bytes };
    if (!input) return null;
    const image = input.raw
      ? sharp(input.data, { raw: input.raw })
      : sharp(input.data, { failOn: 'error' });
    const meta = await image.metadata();
    if (meta.format === 'svg') return null;
    return await image
      .resize(ICON_SIZE, ICON_SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// The search

/** Icon files: raster images, or a missing or generic type (decoding decides). */
const isIconType = (type: string) =>
  isAcceptedImageType(type) || type === '' || type === 'application/octet-stream';

/**
 * Find the icon of the site a link points to, as the stored PNG, or null.
 * Reads the linked page's icon links, then tries `/favicon.ico` on its site;
 * gives up after `budgetMs` in all.
 */
export async function findSiteIcon(
  link: string,
  budgetMs: number = ICON_SEARCH_MS,
): Promise<Buffer | null> {
  const deadline = Date.now() + budgetMs;
  const left = () => deadline - Date.now();
  let origin: string;
  try {
    origin = new URL(link).origin;
  } catch {
    return null;
  }
  const candidates: string[] = [];
  try {
    const page = await safeFetch(link, {
      maxBytes: MAX_PAGE_BYTES,
      truncate: true,
      accept: (type) => HTML_TYPES.has(type),
      timeoutMs: left(),
    });
    origin = page.url.origin;
    const html = new TextDecoder('utf-8').decode(page.body);
    candidates.push(...timeLimited(() => iconLinks(html, page.url)));
  } catch {
    // Many recipe sites refuse pages to servers; /favicon.ico still answers.
  }
  const fallback = `${origin}/favicon.ico`;
  if (!candidates.includes(fallback)) candidates.push(fallback);
  for (const url of candidates.slice(0, MAX_CANDIDATES)) {
    if (left() <= 0) break;
    try {
      const file = await safeFetch(url, {
        maxBytes: MAX_ICON_BYTES,
        accept: isIconType,
        timeoutMs: left(),
      });
      const png = await iconPng(file.body);
      if (png) return png;
    } catch {
      // Try the next one.
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Storing

export interface SiteIconDeps {
  db: Db;
  photos: PhotoStore;
  householdId: string;
  /** Current time as an ISO timestamp. */
  now: () => string;
  newId: () => string;
  /** The search; tests may replace it. */
  find?: (link: string) => Promise<Buffer | null>;
}

/** Searches in flight, by household and host, so one site is never looked up twice at once. */
const inFlight = new Map<string, Promise<void>>();

async function lookUp(deps: SiteIconDeps, host: string, link: string): Promise<void> {
  const { db, householdId } = deps;
  const png = await (deps.find ?? findSiteIcon)(link).catch(() => null);
  let iconId: string | null = null;
  if (png) {
    iconId = deps.newId();
    try {
      await deps.photos.saveIcon(iconId, png);
    } catch {
      await deps.photos.removeIcon(iconId).catch(() => {});
      iconId = null;
    }
  }
  const checkedAt = deps.now();
  const old = db
    .select()
    .from(site)
    .where(and(eq(site.householdId, householdId), eq(site.host, host)))
    .get();
  // Never replace an icon with nothing.
  const keep = iconId ?? old?.iconId ?? null;
  db.insert(site)
    .values({ householdId, host, iconId: keep, checkedAt })
    .onConflictDoUpdate({ target: [site.householdId, site.host], set: { iconId: keep, checkedAt } })
    .run();
  if (old?.iconId && iconId && old.iconId !== iconId) {
    await deps.photos.removeIcon(old.iconId).catch(() => {});
  }
}

/**
 * Make sure the site a dish link points to has been looked at (design
 * section 5, Site icons): a site with no row is looked up now; one with no
 * icon is looked up again once its last check is a week old; one with an
 * icon is left alone. Never throws.
 */
export async function ensureSiteIcon(
  deps: SiteIconDeps,
  link: string | null | undefined,
): Promise<void> {
  const host = siteKey(link);
  if (!host || !link) return;
  try {
    const row = deps.db
      .select()
      .from(site)
      .where(and(eq(site.householdId, deps.householdId), eq(site.host, host)))
      .get();
    if (row?.iconId) return;
    if (row && Date.parse(deps.now()) - Date.parse(row.checkedAt) < RETRY_AFTER_MS) return;
    const key = `${deps.householdId} ${host}`;
    let running = inFlight.get(key);
    if (!running) {
      running = lookUp(deps, host, link).finally(() => inFlight.delete(key));
      inFlight.set(key, running);
    }
    await running;
  } catch {
    // An icon is never worth failing a save over.
  }
}

/**
 * Look up every site that the household's dish links point to and that has
 * no row yet (dishes saved before site icons existed, or while offline).
 * One site at a time; never throws.
 */
export async function backfillSiteIcons(deps: SiteIconDeps): Promise<number> {
  const links = deps.db
    .select({ linkUrl: dish.linkUrl })
    .from(dish)
    .where(and(eq(dish.householdId, deps.householdId), isNotNull(dish.linkUrl)))
    .all();
  const known = new Set(
    deps.db
      .select({ host: site.host })
      .from(site)
      .where(eq(site.householdId, deps.householdId))
      .all()
      .map((s) => s.host),
  );
  const todo = new Map<string, string>();
  for (const { linkUrl } of links) {
    const host = siteKey(linkUrl);
    if (host && !known.has(host) && !todo.has(host)) todo.set(host, linkUrl!);
  }
  for (const link of todo.values()) await ensureSiteIcon(deps, link);
  return todo.size;
}
