/**
 * A recipe page's name, image and recipe, wherever the page was read: by the
 * server from a pasted link (`server/link-preview.ts`, design section 9), or in
 * the person's own browser by the bookmark (design 6.6, From the browser
 * bookmark). The helpers both use come first, then what the bookmark sends and
 * how the form reads it.
 */
import { z } from 'zod';
import { decodeEntities } from './html';
import { findRecipe, nodesById, normalizeRecipe } from './recipe';
import type { LinkPreview } from './types';

/** Text with entities decoded and spaces tidied, or null when there is none. */
export function clean(text: string | undefined): string | null {
  if (text == null) return null;
  const t = decodeEntities(text).replace(/\s+/g, ' ').trim();
  return t === '' ? null : t;
}

/** An http(s) URL resolved against the page, or null. */
export function absoluteUrl(raw: string | null, base: URL): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw, base);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** A text value as one tidy line: the first of a list, tags removed. */
export function textOf(value: unknown): string | null {
  const first = Array.isArray(value) ? value.find((v) => typeof v === 'string') : value;
  return typeof first === 'string' ? clean(first.replace(/<[^>]*>/g, ' ')) : null;
}

/** Lowercase letters and digits only, for comparing site names. */
function squash(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

/** Whether text names the site: its `og:site_name`, or its host ("Serious Eats" for seriouseats.com). */
function isSiteName(text: string, siteName: string | null, host: string): boolean {
  const t = squash(text);
  if (t === '') return false;
  if (siteName && t === squash(siteName)) return true;
  const labels = host
    .replace(/^www\./, '')
    .split('.')
    .slice(0, -1);
  return labels.some((label) => squash(label) === t) || squash(labels.join('')) === t;
}

/** Text with a part removed, unless that leaves nothing. */
function without(text: string, part: RegExp): string {
  const rest = text.replace(part, '').trim();
  return rest === '' ? text : rest;
}

/**
 * A page title or recipe name trimmed to the dish (design 9): no site name
 * after a separator, and no "Recipe" at either end. Nothing else is rewritten.
 */
export function dishName(title: string, siteName: string | null, host: string): string {
  let name = without(title, /\s*\|.*$/s);
  const suffix = /^(.*\S)(?:\s+[-–—]|:)\s+(.+)$/s.exec(name);
  if (suffix && isSiteName(suffix[2]!, siteName, host)) name = suffix[1]!;
  name = without(name, /^recipes?\s*[:\-–—]\s*/i);
  name = without(name, /\s*(?:[-–—:]\s*)?[([]?\brecipes?[)\]]?$/i);
  return name;
}

// ---------------------------------------------------------------------------
// The browser bookmark

/** What the bookmark reads from the open page. Everything but the data may be missing. */
const SentPage = z.object({
  /** `og:title`, else the page's title. */
  title: z.string().optional(),
  /** `og:site_name`. */
  site: z.string().optional(),
  /** `og:image`, else `twitter:image`. */
  image: z.string().optional(),
  /** The page's JSON-LD blocks, parsed, without reviews and comments. */
  data: z.array(z.unknown()),
});

/** The most the bookmark puts in an address (browsers limit its length); over it, no recipe data. */
const MAX_SENT = 1_500_000;

/**
 * The bookmark's program. It runs on the recipe site's page, not in the app, so
 * it stands alone, uses nothing of ours and asks the site for nothing.
 */
const program = (appOrigin: string) => `(function () {
  var meta = function (keys) {
    for (var i = 0; i < keys.length; i++) {
      var e = document.querySelector('meta[property="' + keys[i] + '"],meta[name="' + keys[i] + '"]');
      if (e && e.content) return e.content;
    }
  };
  var data = [];
  document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
    var skip = function (key, value) {
      return key === 'review' || key === 'reviews' || key === 'comment' ? undefined : value;
    };
    try {
      data.push(JSON.parse(s.textContent.replace(/[\\r\\n\\t]+/g, ' '), skip));
    } catch (e) {}
  });
  var pack = function (data) {
    return encodeURIComponent(JSON.stringify({
      title: meta(['og:title']) || document.title,
      site: meta(['og:site_name']),
      image: meta(['og:image', 'twitter:image']),
      data: data
    }));
  };
  var sent = pack(data);
  if (sent.length > ${MAX_SENT}) sent = pack([]);
  var url = ${JSON.stringify(appOrigin)} + '/dishes/new?link=' +
    encodeURIComponent(location.href.split('#')[0]) + '&from=page#page=' + sent;
  if (!window.open(url, '_blank')) location.href = url;
})();`;

/** The bookmark's address: a `javascript:` link that opens the app at `appOrigin`. */
export function bookmarkAddress(appOrigin: string): string {
  return `javascript:${encodeURIComponent(program(appOrigin))}`;
}

/**
 * What the bookmark sent, from the part of the form's address after the `#`,
 * as the link preview gives a page. Null when nothing came or it is not in the
 * bookmark's shape. Anyone can write such an address, so nothing in it is trusted.
 */
export function readSentPage(hash: string, link: string): LinkPreview | null {
  const sent = /^#page=(.+)$/s.exec(hash)?.[1];
  if (!sent) return null;
  try {
    const page = SentPage.parse(JSON.parse(decodeURIComponent(sent)));
    const url = new URL(link);
    const node = findRecipe(page.data);
    const name = (node && textOf(node.name)) ?? clean(page.title);
    return {
      title: name && dishName(name, clean(page.site), url.hostname),
      imageUrl: absoluteUrl(clean(page.image), url),
      recipe: node && normalizeRecipe(node, nodesById(page.data)),
    };
  } catch {
    return null;
  }
}
