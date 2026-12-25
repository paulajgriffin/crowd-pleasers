/**
 * Link preview (design 6.6 and 9): the dish name, preview image and recipe of a
 * recipe page, read from its recipe data's `name` / `og:title` / `<title>`
 * (trimmed by `dishName`), `og:image` /
 * `twitter:image`, and its recipe data in JSON-LD, microdata or h-recipe (put
 * in the stored shape by `shared/recipe.ts`). Fetched with the safe outbound fetch. Never fails: an unreadable page gives
 * nulls, and the form stays silent.
 */
import type { LinkPreview, Recipe } from '../shared/types';
import { attributes, decodeEntities } from '../shared/html';
import { pageLines, withPageHeadings } from '../shared/headings';
import { absoluteUrl, clean, dishName, textOf } from '../shared/page';
import { findRecipe, nodesById, normalizeRecipe } from '../shared/recipe';
import { safeFetch } from './fetch-guard';
import { microdataItems, microformatItems } from './markup';
import { timeLimited } from './time-limit';

/** Only the start of a page is read; the tags and recipe data we want come early. */
export const MAX_HTML_BYTES = 2 * 1024 * 1024;

const HTML_TYPES = new Set(['', 'text/html', 'application/xhtml+xml']);

/** The parsed contents of a page's `<script type="application/ld+json">` blocks. */
export function jsonLdBlocks(html: string): unknown[] {
  const blocks: unknown[] = [];
  const re = /<script\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/script\s*>/gi;
  for (const m of html.matchAll(re)) {
    const type = attributes(m[1]!).get('type')?.trim().toLowerCase();
    if (type !== 'application/ld+json') continue;
    const json = m[2]!.trim().replace(/^<!\[CDATA\[|\]\]>$/g, '');
    try {
      blocks.push(JSON.parse(json));
    } catch {
      // Sites often leave raw line breaks inside strings; as spaces they parse.
      try {
        blocks.push(JSON.parse(json.replace(/[\r\n\t]+/g, ' ')));
      } catch {
        // Unreadable: skip this block.
      }
    }
  }
  return blocks;
}

interface PageRecipe {
  recipe: Recipe;
  /** The dish name in the same recipe data, if it gives one. */
  name: string | null;
}

/**
 * The page's recipe (design 9): JSON-LD, microdata, then h-recipe; the first
 * with both ingredients and steps, else the first with either.
 */
function pageRecipe(html: string): PageRecipe | null {
  const sources = [jsonLdBlocks, microdataItems, microformatItems];
  let partial: PageRecipe | null = null;
  for (const read of sources) {
    const data = read(html);
    const node = findRecipe(data);
    // Other properties may point by @id to nodes elsewhere in the same data (design 5, Recipes).
    const recipe = node && normalizeRecipe(node, nodesById(data));
    if (!recipe) continue;
    const found = { recipe, name: textOf(node.name) };
    if (recipe.recipeIngredient && recipe.recipeInstructions) return found;
    partial ??= found;
  }
  return partial;
}

/** Read the preview from a page's HTML. `pageUrl` resolves relative image URLs. */
export function parsePreview(html: string, pageUrl: URL): LinkPreview {
  const uncommented = html.replace(/<!--[\s\S]*?-->/g, '');
  const found = pageRecipe(uncommented);
  // Ignore anything inside scripts too, where tag-like text is common.
  const text = uncommented.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '');

  const meta = new Map<string, string>();
  for (const m of text.matchAll(/<meta\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)) {
    const attrs = attributes(m[1]!);
    const key = (attrs.get('property') ?? attrs.get('name') ?? '').trim().toLowerCase();
    const content = attrs.get('content');
    if (key && content != null && !meta.has(key)) meta.set(key, content);
  }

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

  const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(text)?.[1];
  const pageName = found?.name ?? clean(meta.get('og:title')) ?? clean(titleTag);
  const title = pageName && dishName(pageName, clean(meta.get('og:site_name')), pageUrl.hostname);

  const imageKeys = [
    'og:image',
    'og:image:secure_url',
    'og:image:url',
    'twitter:image',
    'twitter:image:src',
  ];
  let imageUrl: string | null = null;
  for (const key of imageKeys) {
    imageUrl = absoluteUrl(clean(meta.get(key)), base);
    if (imageUrl) break;
  }
  const recipe = found && withPageHeadings(found.recipe, pageLines(text));
  return { title, imageUrl, recipe };
}

/** A fetched body as text, in its declared charset (else UTF-8). */
export function decodeBody(body: Uint8Array, charset: string | null): string {
  if (charset) {
    try {
      return new TextDecoder(charset).decode(body);
    } catch {
      // Unknown label: fall back to UTF-8.
    }
  }
  return new TextDecoder('utf-8').decode(body);
}

/**
 * Fetch a page and read its preview. Throws when the page cannot be fetched
 * (the reread-links command tells that apart from a page without recipe data), or
 * when reading it takes too long (time-limit.ts).
 */
export async function readLinkPreview(url: string, timeoutMs?: number): Promise<LinkPreview> {
  const page = await safeFetch(url, {
    maxBytes: MAX_HTML_BYTES,
    truncate: true,
    accept: (type) => HTML_TYPES.has(type),
    timeoutMs,
  });
  const html = decodeBody(page.body, page.charset);
  return timeLimited(() => parsePreview(html, page.url));
}

/** Fetch a page and read its preview; nulls for anything that goes wrong. */
export async function fetchLinkPreview(url: string, timeoutMs?: number): Promise<LinkPreview> {
  try {
    return await readLinkPreview(url, timeoutMs);
  } catch {
    return { title: null, imageUrl: null, recipe: null };
  }
}
