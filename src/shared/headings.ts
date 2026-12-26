/**
 * The headings among a page's ingredients (design section 5, Parts of a
 * recipe): "Dough:", "Filling:". Recipe data gives ingredients as one flat
 * list, so the headings are read from the page's text, around the ingredients
 * the data gave. Only headings are ever added: when the ingredients are not all
 * found in the page, in order, the list stays as it was.
 *
 * Pure: the server reads the lines from a page's HTML (`pageLines`), and the
 * browser bookmark sends them from the open page (page.ts).
 */
import { attributes, decodeEntities } from './html';
import type { Recipe } from './types';

/** A line of a page's text, and the element it is in with its classes ("h4.group-name"). */
export type PageLine = readonly [text: string, kind: string];

/** Elements that start and end a line of text. The bookmark's program uses the same list. */
export const LINE_ELEMENTS = (
  'address article aside blockquote body br button dd div dl dt fieldset figure footer form ' +
  'h1 h2 h3 h4 h5 h6 header hr legend li main nav ol p section table tbody td th thead tr ul'
).split(' ');
const LINE = new Set(LINE_ELEMENTS);

/** The lines of a page's text, with comments, scripts and styles left out. */
export function pageLines(html: string): PageLine[] {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|template|noscript|svg)\b[\s\S]*?<\/\1\s*>/gi, '');
  const lines: PageLine[] = [];
  let kind = '';
  let line = '';
  const flush = () => {
    const tidy = decodeEntities(line).replace(/\s+/g, ' ').trim();
    if (tidy) lines.push([tidy, kind]);
    line = '';
  };
  const tokens = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)|</g;
  for (const m of text.matchAll(tokens)) {
    const [, slash, rawTag, attrs, chars] = m;
    if (!rawTag) {
      line += chars ?? '<';
      continue;
    }
    const tag = rawTag.toLowerCase();
    if (!LINE.has(tag)) continue;
    flush();
    kind = slash ? '' : lineKind(tag, attributes(attrs ?? '').get('class') ?? '');
  }
  flush();
  return lines;
}

const lineKind = (tag: string, classes: string) =>
  [tag, ...classes.split(/\s+/).filter(Boolean)].join('.');

/** Letters and digits alone, so that spacing, bullets, tick boxes and punctuation do not matter. */
const keyOf = (text: string) =>
  text
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase();

/** The most lines between one ingredient and the next: a footnote, an advert, a heading. */
const MAX_BETWEEN = 4;
/** The most lines one ingredient is split over: its amount, its unit, its food. */
const MAX_SPLIT = 3;
const MAX_HEADING = 60;

/** What pages put around an ingredient list that is not the name of a part. */
const NOT_A_HEADING =
  /^(?:(?:the |recipe )?ingredients?(?: list)?|us(?: customary)?|metric|imperial|units?|scale|cups|grams|cook mode.*|prevent your screen.*|advertisements?|sponsored|(?:de)?select all|shop.*|buy.*|print.*|save.*|add to.*|jump to.*|view.*|see .*|serves\b.*|servings?\b.*|yields?\b.*|makes\b.*|or|and|plus)$/i;

/** The heading in a line, without its colon and footnote mark; null when it is not one. */
function headingIn(line: string): string | null {
  const text = line.replace(/[\s:*†‡]+$/u, '');
  if (text.length > MAX_HEADING || !/^\p{L}/u.test(text) || /[.!?;,]$/.test(text)) return null;
  return NOT_A_HEADING.test(text) ? null : text;
}

/** How many lines from `at` are this ingredient (it may be split over a few); 0 when they are not. */
function linesHolding(ingredient: string, keys: readonly string[], at: number): number {
  let joined = '';
  for (let n = 1; n <= MAX_SPLIT && at + n <= keys.length; n++) {
    joined += keys[at + n - 1]!;
    if (joined === ingredient) return n;
    if (!ingredient.startsWith(joined)) return 0;
  }
  return 0;
}

/**
 * The line above each ingredient that starts a group (null for the others),
 * when every ingredient is found in order from line `start`; else null.
 */
function linesAbove(
  ingredients: readonly string[],
  keys: readonly string[],
  start: number,
): (number | null)[] | null {
  const above: (number | null)[] = [];
  let at = start;
  for (const [i, ingredient] of ingredients.entries()) {
    let skipped = 0;
    let held = linesHolding(ingredient, keys, at);
    while (held === 0 && i > 0 && skipped < MAX_BETWEEN && at < keys.length) {
      at++;
      skipped++;
      held = linesHolding(ingredient, keys, at);
    }
    if (held === 0) return null;
    above.push((i === 0 && at > 0) || skipped > 0 ? at - 1 : null);
    at += held;
  }
  return above;
}

/** The ingredients with the page's headings among them ("Dough:"); as they were when it has none. */
export function withHeadings(ingredients: readonly string[], lines: readonly PageLine[]): string[] {
  const flat = [...ingredients];
  if (flat.length < 2 || flat.some((i) => i.trimEnd().endsWith(':'))) return flat;
  const wanted = flat.map(keyOf);
  if (wanted.includes('')) return flat;
  // Lines of symbols alone (a tick box, a bullet) say nothing.
  const read = lines.map(([text, kind]) => ({ text, kind, key: keyOf(text) }));
  const said = read.filter((l) => l.key !== '');
  const keys = said.map((l) => l.key);

  // A page can show the list more than once; the first with headings is used.
  for (let start = 0; start < keys.length; start++) {
    if (linesHolding(wanted[0]!, keys, start) === 0) continue;
    const above = linesAbove(wanted, keys, start);
    if (!above) continue;
    const headings = above.map((at) => (at === null ? null : headingIn(said[at]!.text)));
    const kinds = new Set(
      above.filter((_, i) => i > 0 && headings[i] != null).map((at) => said[at!]!.kind),
    );
    if (kinds.size === 0) continue;
    if (above[0] == null || !kinds.has(said[above[0]]!.kind)) headings[0] = null;
    return flat.flatMap((line, i) => (headings[i] ? [`${headings[i]}:`, line] : [line]));
  }
  return flat;
}

/** A page's recipe with the headings its ingredient list shows. */
export function withPageHeadings(recipe: Recipe, lines: readonly PageLine[]): Recipe {
  if (!recipe.recipeIngredient) return recipe;
  return { ...recipe, recipeIngredient: withHeadings(recipe.recipeIngredient, lines) };
}
