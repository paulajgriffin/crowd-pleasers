/**
 * Recipes (design section 5, Recipes, and 6.6). A dish's recipe is stored as
 * a schema.org Recipe in JSON-LD (`Recipe` in types.ts) and read and edited as
 * text in one layout:
 *
 *   Serves 4
 *
 *   Ingredients
 *   - 1 pound dried black beans
 *
 *   Steps
 *   1. Soak the beans overnight.
 *
 * This module converts between the two, and turns a recipe page's own Recipe
 * data, in whatever shape the site publishes it, into the stored shape. Only
 * structured data is read here; the headings among a page's ingredients, which
 * that data has no place for, are added by headings.ts.
 * Pure, so the server, the fake Api and the form always agree.
 */
import { decodeEntities } from './html';
import { RECIPE_EXTRAS_MAX, recipeExtras } from './types';
import type { HowToSection, HowToStep, JsonValue, Recipe } from './types';

type Node = Record<string, unknown>;

/** Recipes are rarely nested deeply; this bounds the walk over hostile data. */
const MAX_DEPTH = 8;

const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && !Array.isArray(v);

const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);

/** Steps and section headings in order, the common form of every instruction shape. */
type Entry = { heading: string } | { step: string };

/** A stored recipe from its parts; null when it has neither ingredients nor steps. */
function buildRecipe(yieldLine: string | null, items: string[], entries: Entry[]): Recipe | null {
  const instructions: (HowToStep | HowToSection)[] = [];
  let section: HowToSection | null = null;
  for (const e of entries) {
    if ('heading' in e) {
      // Added to the list with its first step: a heading without steps is dropped.
      section = { '@type': 'HowToSection', name: e.heading, itemListElement: [] };
      continue;
    }
    const step: HowToStep = { '@type': 'HowToStep', text: e.step };
    if (section) {
      if (section.itemListElement.length === 0) instructions.push(section);
      section.itemListElement.push(step);
    } else {
      instructions.push(step);
    }
  }
  if (items.length === 0 && instructions.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    ...(yieldLine ? { recipeYield: yieldLine } : {}),
    ...(items.length > 0 ? { recipeIngredient: items } : {}),
    ...(instructions.length > 0 ? { recipeInstructions: instructions } : {}),
  };
}

// ---------------------------------------------------------------------------
// Import: a page's Recipe data, in any of its shapes

/** Whether a node has this schema.org type ("Recipe", "schema:Recipe", "https://schema.org/Recipe"). */
function hasType(node: Node, type: string): boolean {
  return asList(node['@type']).some(
    (t) =>
      typeof t === 'string' && (t === type || t.endsWith(`/${type}`) || t.endsWith(`:${type}`)),
  );
}

/** The text of a value, one string per line: tags removed, entities decoded, spaces tidied. */
function lines(value: unknown): string[] {
  if (typeof value === 'number') return [String(value)];
  if (typeof value !== 'string') return [];
  const text = value.replace(/<br\s*\/?>|<\/(?:p|li|div|h\d)\s*>/gi, '\n').replace(/<[^>]*>/g, ' ');
  return decodeEntities(text)
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l !== '');
}

/** The text of a value as one line. */
function oneLine(value: unknown): string | null {
  const text = lines(value).join(' ');
  return text === '' ? null : text;
}

/** The first Recipe anywhere in the data: at the top, in a list, in `@graph`, as `mainEntity`… */
export function findRecipe(data: unknown, depth = 0): Node | null {
  if (depth > MAX_DEPTH) return null;
  if (Array.isArray(data)) {
    for (const item of data) {
      const found = findRecipe(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!isNode(data)) return null;
  if (hasType(data, 'Recipe')) return data;
  for (const value of Object.values(data)) {
    if (typeof value !== 'object') continue;
    const found = findRecipe(value, depth + 1);
    if (found) return found;
  }
  return null;
}

/** A number of servings, perhaps with a use: "4", "4-6 people", "6 as a main". */
const SERVINGS =
  /^(\d+(?:\s*(?:-|–|to)\s*\d+)?)(?:\s+(?:servings?|people|persons?|portions?))?(\s+as\s.+)?$/i;
const YIELD_WORD = /^(?:serves|makes|yields?|servings)\b/i;

/**
 * "Serves 4", "Makes 1 10-inch cake", or a yield that already says what it is.
 * Also how pasted text's yield is written (design section 5, Pasted recipe text).
 */
export function yieldLine(value: unknown): string | null {
  const options = asList(value)
    .map(oneLine)
    .filter((v): v is string => v !== null);
  // Sites often give ["8", "8 servings"]; the one with words says more.
  const found = options.find((o) => /\p{L}/u.test(o)) ?? options[0];
  // A label is not part of the yield: "Servings: 4", "Yield: 2 loaves".
  const text = found?.replace(/^(?:servings|yields?|serves|makes)\s*:\s*/i, '');
  if (!text) return null;
  const count = SERVINGS.exec(text);
  if (count) return `Serves ${count[1]}${count[2] ?? ''}`;
  if (YIELD_WORD.test(text)) return text[0]!.toUpperCase() + text.slice(1);
  return `Makes ${text}`;
}

const BULLET = /^[-–•*]\s*/;

function ingredients(value: unknown): string[] {
  return asList(value)
    .flatMap(lines)
    .map((l) => l.replace(BULLET, ''))
    .filter((l) => l !== '');
}

/** A step's own number, which the formatted list replaces: "1. ", "Step 2: ", "3) ". */
const STEP_NUMBER = /^(?:step\s*)?\d+\s*[.):]\s*/i;
const stripNumber = (step: string) => step.replace(STEP_NUMBER, '');

/**
 * `recipeInstructions` in any of its shapes: one text block, a list of
 * strings, HowToSteps, HowToSections of HowToSteps, or an ItemList.
 */
function instructions(value: unknown, out: Entry[], depth = 0): void {
  if (depth > MAX_DEPTH) return;
  if (typeof value === 'string') {
    for (const line of lines(value)) {
      const step = stripNumber(line);
      if (step) out.push({ step });
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) instructions(item, out, depth + 1);
    return;
  }
  if (!isNode(value)) return;
  if (hasType(value, 'HowToSection')) {
    const heading = oneLine(value.name);
    if (heading) out.push({ heading });
    instructions(value.itemListElement, out, depth + 1);
    return;
  }
  const text = oneLine(value.text);
  if (text) {
    const step = stripNumber(text);
    if (step) out.push({ step });
  } else if (value.itemListElement != null) {
    instructions(value.itemListElement, out, depth + 1);
  } else if (value.item != null) {
    instructions(value.item, out, depth + 1);
  } else {
    const name = oneLine(value.name);
    if (name) out.push({ step: stripNumber(name) });
  }
}

/** A step that opens by naming the part it starts: "To make the dough: Weigh your flour…". */
const PART_OPENING =
  /^((?:to\s+(?:make|prepare|assemble|finish|bake|cook|shape|fill|frost|ice|glaze|decorate|serve|store|freeze)|for\s+the)\b[^.:;!?]{0,50}):\s+(\S.*)$/i;

/**
 * Sections from the steps' own opening words, for a page that gives none
 * (design section 5, Parts of a recipe). One such step alone is left as it is.
 */
function withPartOpenings(entries: Entry[]): Entry[] {
  if (entries.some((e) => 'heading' in e)) return entries;
  const openings = entries.map((e) => ('step' in e ? PART_OPENING.exec(e.step) : null));
  if (openings.filter(Boolean).length < 2) return entries;
  return entries.flatMap((e, i): Entry[] => {
    const opening = openings[i];
    if (!opening) return [e];
    const step = opening[2]!;
    return [{ heading: opening[1]!.trim() }, { step: step[0]!.toUpperCase() + step.slice(1) }];
  });
}

/** Nodes of a page's JSON-LD by their `@id`, for resolving references to them. */
export type NodesById = ReadonlyMap<string, Node>;

/** Every node in the data that has an `@id` and says something about it (not only a reference). */
export function nodesById(data: unknown): NodesById {
  const found = new Map<string, Node>();
  const walk = (value: unknown, depth: number) => {
    if (depth > MAX_DEPTH || typeof value !== 'object' || value === null) return;
    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1);
      return;
    }
    const node = value as Node;
    const id = node['@id'];
    if (typeof id === 'string' && Object.keys(node).length > 1 && !found.has(id)) {
      found.set(id, node);
    }
    for (const child of Object.values(node)) walk(child, depth + 1);
  };
  walk(data, 0);
  return found;
}

/**
 * Properties of a page's Recipe the stored shape does not hold as is: the app
 * sets `@context` and `@type`, the shown three (and their older names) are
 * replaced by the tidied versions, and readers' reviews and comments are not
 * kept (design section 5, Recipes).
 */
const NOT_KEPT = new Set([
  '@context',
  '@type',
  'recipeYield',
  'yield',
  'recipeIngredient',
  'ingredients',
  'recipeInstructions',
  'review',
  'reviews',
  'comment',
]);

/** A reference to another node (`{ "@id": … }` alone), replaced by that node; no deeper. */
function resolved(value: unknown, refs: NodesById, depth = 0): unknown {
  if (depth > MAX_DEPTH) return undefined;
  if (Array.isArray(value)) return value.map((v) => resolved(v, refs, depth + 1));
  if (!isNode(value)) return value;
  const keys = Object.keys(value);
  if (keys.length === 1 && typeof value['@id'] === 'string') {
    return refs.get(value['@id']) ?? value;
  }
  return Object.fromEntries(keys.map((k) => [k, resolved(value[k], refs, depth + 1)]));
}

/** A value as JSON would keep it: no functions, undefined or non-finite numbers. */
function asJson(value: unknown): JsonValue | undefined {
  const text = JSON.stringify(value);
  return text === undefined ? undefined : (JSON.parse(text) as JsonValue);
}

/**
 * The page's other Recipe properties, as the page gives them, references
 * resolved one level; the largest are dropped until the rest fit the limit.
 */
function otherProperties(node: Node, refs: NodesById): Record<string, JsonValue> {
  const kept: [string, JsonValue, number][] = [];
  for (const [key, value] of Object.entries(node)) {
    if (NOT_KEPT.has(key)) continue;
    const json = asJson(resolved(value, refs));
    if (json === undefined) continue;
    kept.push([key, json, JSON.stringify(json).length]);
  }
  const fits = () =>
    JSON.stringify(Object.fromEntries(kept.map(([k, v]) => [k, v]))).length <= RECIPE_EXTRAS_MAX;
  while (kept.length > 0 && !fits()) {
    let largest = 0;
    for (let i = 1; i < kept.length; i++) if (kept[i]![2] > kept[largest]![2]) largest = i;
    kept.splice(largest, 1);
  }
  return Object.fromEntries(kept.map(([k, v]) => [k, v]));
}

/**
 * A page's Recipe node in the stored shape, with its other properties kept,
 * or null when it has neither ingredients nor steps. `refs` resolves the
 * node's `@id` references to other nodes of the same page's JSON-LD.
 */
export function normalizeRecipe(node: Node, refs: NodesById = new Map()): Recipe | null {
  const entries: Entry[] = [];
  instructions(node.recipeInstructions, entries);
  const recipe = buildRecipe(
    yieldLine(node.recipeYield ?? node.yield),
    ingredients(node.recipeIngredient ?? node.ingredients),
    withPartOpenings(entries),
  );
  return recipe && withExtras(recipe, otherProperties(node, refs));
}

/** The recipe in a page's JSON-LD (one parsed block, or a list of them), or null. */
export function recipeFromJsonLd(data: unknown): Recipe | null {
  const node = findRecipe(data);
  return node ? normalizeRecipe(node, nodesById(data)) : null;
}

/**
 * Whether there is a recipe to read and cook from: ingredients or
 * instructions. A stored recipe can hold a dish's details alone (design
 * section 5, Dish details), and that is not a recipe.
 */
export function hasRecipeText(recipe: Recipe | null | undefined): recipe is Recipe {
  return (
    !!recipe && (recipe.recipeIngredient !== undefined || recipe.recipeInstructions !== undefined)
  );
}

// ---------------------------------------------------------------------------
// Other properties (design section 5, Recipes): stored, never shown

export { recipeExtras };

/**
 * A recipe with these other properties in place of its own: how the form
 * keeps an imported recipe's other properties through an edit of its text.
 * Null stays null (an emptied recipe takes nothing with it).
 */
export function withExtras(
  recipe: Recipe | null,
  extras: Record<string, JsonValue>,
): Recipe | null {
  if (!recipe) return null;
  const shown: Recipe = {
    '@context': recipe['@context'],
    '@type': recipe['@type'],
    ...(recipe.recipeYield !== undefined ? { recipeYield: recipe.recipeYield } : {}),
    ...(recipe.recipeIngredient !== undefined ? { recipeIngredient: recipe.recipeIngredient } : {}),
    ...(recipe.recipeInstructions !== undefined
      ? { recipeInstructions: recipe.recipeInstructions }
      : {}),
  };
  return { ...shown, ...recipeExtras(extras) };
}

// ---------------------------------------------------------------------------
// Stored recipe ↔ text

/** The recipe as the dish page shows it and the form edits it. */
export function recipeToText(recipe: Recipe): string {
  const ins = recipe.recipeInstructions;
  // Free text with nothing else is shown exactly as written.
  if (typeof ins === 'string' && !recipe.recipeYield && !recipe.recipeIngredient) return ins;

  const blocks: string[] = [];
  if (recipe.recipeYield) blocks.push(recipe.recipeYield);
  if (recipe.recipeIngredient) {
    blocks.push(['Ingredients', ...recipe.recipeIngredient.map((i) => `- ${i}`)].join('\n'));
  }
  if (typeof ins === 'string') {
    blocks.push(`Steps\n${ins}`);
  } else if (ins) {
    const out = ['Steps'];
    let n = 0;
    for (const item of ins) {
      if (item['@type'] === 'HowToSection') {
        if (out.length > 1) out.push('');
        out.push(item.name);
        for (const step of item.itemListElement) out.push(`${++n}. ${step.text}`);
      } else {
        out.push(`${++n}. ${item.text}`);
      }
    }
    blocks.push(out.join('\n'));
  }
  return blocks.join('\n\n');
}

const INGREDIENTS_HEADING = /^ingredients:?$/i;
const STEPS_HEADING = /^(?:steps|method|instructions|directions):?$/i;
const NUMBERED_STEP = /^(?:step\s*)?\d+\s*[.):]\s*(\S.*)$/i;

/** Text in the recipe layout as structured parts, or null when it does not follow the layout. */
function parseLayout(text: string): Recipe | null {
  let part: 'start' | 'ingredients' | 'steps' = 'start';
  let yieldText: string | null = null;
  let sawIngredients = false;
  let sawSteps = false;
  const items: string[] = [];
  const entries: Entry[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line === '') continue;
    if (INGREDIENTS_HEADING.test(line)) {
      if (sawIngredients || sawSteps) return null;
      sawIngredients = true;
      part = 'ingredients';
    } else if (STEPS_HEADING.test(line)) {
      if (sawSteps) return null;
      sawSteps = true;
      part = 'steps';
    } else if (part === 'start') {
      if (yieldText !== null || !YIELD_WORD.test(line)) return null;
      yieldText = line;
    } else if (part === 'ingredients') {
      const item = line.replace(BULLET, '').trim();
      if (item) items.push(item);
    } else {
      const numbered = NUMBERED_STEP.exec(line);
      entries.push(numbered ? { step: numbered[1]!.trim() } : { heading: line });
    }
  }
  // Every part that is there must hold something, and every heading must have steps.
  const headingsHaveSteps = entries.every(
    (e, i) => 'step' in e || (entries[i + 1] !== undefined && 'step' in entries[i + 1]!),
  );
  if ((sawIngredients && items.length === 0) || !headingsHaveSteps) return null;
  if (sawSteps && !entries.some((e) => 'step' in e)) return null;
  if (!sawIngredients && !sawSteps) return null;
  return buildRecipe(yieldText, items, entries);
}

/**
 * The recipe to store for the form's text: structured when the text follows
 * the layout, otherwise the whole text as free-text instructions. Null when blank.
 */
export function recipeFromText(text: string): Recipe | null {
  const trimmed = text.replace(/\r\n?/g, '\n').trim();
  if (trimmed === '') return null;
  return (
    parseLayout(trimmed) ?? {
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      recipeInstructions: trimmed,
    }
  );
}
