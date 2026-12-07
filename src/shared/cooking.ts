/**
 * Amounts for cooking from the dish page (design section 5, Cooking amounts; 6.5 and 6.12):
 * a recipe's lines at a multiple, and the ingredients each step names. Pure
 * functions over a stored recipe; nothing here is stored. Numbers, measures
 * and foods are read as the grocery list reads them (groceries.ts).
 *
 * Both are helps that can be wrong, so every result keeps the recipe's own
 * words: a line is the recipe's line with some numbers changed, and a step's
 * ingredients are whole lines of the list, never words put into its sentence.
 */
import {
  BEFORE_AMOUNT_RE,
  foodWords,
  formatQuantity,
  MULTIPLIERS,
  parseNumber,
  readIngredient,
  readUnit,
  unitWord,
} from './groceries';
import type { Recipe } from './types';

/** The multiples a dish can be cooked at: the Groceries steps without Skip (design 6.12). */
export const COOKING_MULTIPLIERS: readonly number[] = MULTIPLIERS.filter((m) => m > 0);

/** The multiple a dish is cooked at, from its Groceries multiplier: Skip and none cook at ×1. */
export function cookingMultiplier(stored: number | undefined): number {
  return stored !== undefined && COOKING_MULTIPLIERS.includes(stored) ? stored : 1;
}

/** The next multiple up or down, staying within the steps. */
export function stepMultiplier(current: number, by: 1 | -1): number {
  const at = COOKING_MULTIPLIERS.indexOf(cookingMultiplier(current));
  const next = Math.min(COOKING_MULTIPLIERS.length - 1, Math.max(0, at + by));
  return COOKING_MULTIPLIERS[next] ?? 1;
}

// ---------------------------------------------------------------------------
// Multiplying a line

const GLYPH = '[¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]';
/** A number as recipes write it: "2", "1.5", "1/2", "1 1/2", "1-1/2", "½", "1½", "1,000". */
const NUM = String.raw`(?:\d+[\s-]\d+[/⁄]\d+|\d+[/⁄]\d+|\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?(?:\s*${GLYPH})?|${GLYPH})`;
/** A number, or a range of two ("2-3", "2 to 3"). */
const AMOUNTS_RE = new RegExp(
  String.raw`(${NUM})(?:(\s*(?:-|–|—|\bto\b|\bor\b)\s*)(${NUM}))?`,
  'g',
);
const HAS_NUMBER_RE = new RegExp(String.raw`\d|${GLYPH}`);
const ENDS_IN_NUMBER_RE = new RegExp(String.raw`${NUM}\s*$`);
const COUNT_AND_WORD_RE = new RegExp(String.raw`^(.*?)${NUM}\s+([a-z]+\.?)\s*$`, 'i');

function toNumber(text: string): number {
  // "1-1/2" is one and a half, written with a hyphen.
  return parseNumber(text.replace(/^(\d+)-(?=\d+[/⁄]\d)/, '$1 '));
}

/** What follows a number that is a size, a temperature or a time: never multiplied. */
const NOT_AN_AMOUNT_RE =
  /^(?:-\s*[a-z]|\s*-?\s*(?:inch(?:es)?\b|in\.|["”″°%]|degrees?\b|minutes?\b|mins?\b|hours?\b|hrs?\b|seconds?\b|(?:x|×|by)\s*\d))/i;

/** Whether the number ending at `before` and followed by `after` is a size, to leave alone. */
function isSize(before: string, after: string): boolean {
  if (NOT_AN_AMOUNT_RE.test(after)) return true;
  // The second number of "9 x 13".
  if (/\d\s*(?:x|×|by)\s*$/i.test(before)) return true;
  const open = before.lastIndexOf('(') > before.lastIndexOf(')');
  const close = open ? /^[^()]*\)\s*/.exec(after) : null;
  if (close) {
    const next = readUnit(after.slice(close[0].length));
    // A bracketed size before a can, jar, package…: "(14 ounce) can".
    if (next?.unit.kind === 'count' && next.unit.container) return true;
    const outside = before.slice(0, before.lastIndexOf('('));
    // A bracket straight after the line's count is the size of each: "2 (6
    // ounce) fillets". Not when its measure comes after it: "1 2/3 (330 grams) cups".
    const count = ENDS_IN_NUMBER_RE.exec(outside);
    if (count && isLeading(outside.slice(0, count.index)) && next?.unit.kind !== 'measure') {
      return true;
    }
    // So is one after the count and its can, jar, package…: "1 can (28 ounces) tomatoes".
    const held = COUNT_AND_WORD_RE.exec(outside);
    const holder = held && isLeading(held[1] ?? '') ? readUnit(held[2] ?? '') : null;
    if (holder?.unit.kind === 'count' && holder.unit.container) return true;
    // A bracket straight after a size is that size again: "one 8-ounce (225g) onion".
    if (/\d-\s*[a-z]+\.?\s*$/i.test(outside)) return true;
  }
  // A size written without a hyphen or brackets: "28 ounce can".
  const unit = readUnit(after.trimStart());
  if (unit?.unit.kind === 'measure') {
    const next = readUnit(unit.rest);
    if (next?.unit.kind === 'count' && next.unit.container) return true;
  }
  return false;
}

/** Whether nothing but a bullet or a word such as "about" comes before the number. */
function isLeading(before: string): boolean {
  let rest = before.replace(/^\s*[-•*–]?\s*/, '');
  for (let i = 0; i < 4 && BEFORE_AMOUNT_RE.test(rest); i++)
    rest = rest.replace(BEFORE_AMOUNT_RE, '');
  return rest.trim() === '';
}

function showMetric(value: number): string {
  if (value >= 10) return String(Math.round(value));
  return String(Math.max(0.1, Math.round(value * 10) / 10));
}

/**
 * `text` with its amounts multiplied: the number it starts with and, after
 * it, every number followed by a measure; with `every`, every number (the
 * yield line). Sizes are left alone. `changed` says whether any was reached.
 */
function scaleText(text: string, multiplier: number, every: boolean) {
  let out = '';
  let last = 0;
  let changed = false;
  for (const match of text.matchAll(AMOUNTS_RE)) {
    const start = match.index;
    let end = start + match[0].length;
    if (start < last) continue;
    const before = text.slice(0, start);
    // A number that is part of a word ("B12") is not an amount.
    if (/[a-z]$/i.test(before)) continue;
    let low: string | null = match[1] ?? '';
    let joiner = match[2] ?? '';
    let high = match[3] ?? null;
    // "2 or 3-inch": the second number is a size, so this is no range.
    if (high !== null && isSize(before, text.slice(end))) {
      end = start + low.length;
      high = null;
    }
    const after = text.slice(end);
    if (isSize(before, after)) continue;
    const unit = readUnit(after.trimStart());
    const leading = isLeading(before);
    // A later number follows the multiple only when the amount the line starts
    // with does, so a line is never half multiplied.
    // Another amount offered instead: "1 shallot or 3 scallions".
    const instead = /\bor\s+(?:about\s+)?$/i.test(before);
    if (!(every || leading || ((unit || instead) && changed))) continue;

    const metric = unit?.unit.kind === 'measure' && unit.unit.measure.startsWith('metric');
    const show = (n: string) => {
      const value = toNumber(n) * multiplier;
      return metric ? showMetric(value) : formatQuantity(value);
    };
    if (high === null) {
      joiner = '';
      high = low;
      low = null;
    }
    out += text.slice(last, start) + (low === null ? '' : show(low) + joiner) + show(high);
    last = end;
    changed = true;
    // The measure's word follows its number: "1 cup" doubled is "2 cups".
    if (unit) {
      const gap = after.length - after.trimStart().length;
      const word = after.slice(gap, gap + unit.word.length);
      out += after.slice(0, gap) + unitWord(word, toNumber(high) * multiplier);
      last = end + gap + word.length;
    }
  }
  return { text: out + text.slice(last), changed };
}

export interface ScaledLine {
  text: string;
  /**
   * The line has an amount the multiple did not reach ("Finely grated zest
   * from 4 large oranges"): shown as the recipe gives it, and marked.
   */
  asWritten: boolean;
}

/** An ingredient line at a multiple. At ×1 it is exactly as written. */
export function scaleIngredient(line: string, multiplier: number): ScaledLine {
  if (multiplier === 1 || isHeading(line)) return { text: line, asWritten: false };
  const { text, changed } = scaleText(line, multiplier, false);
  if (changed) return { text, asWritten: false };
  const amount = readIngredient(line, { water: true })?.amount ?? null;
  return { text: line, asWritten: HAS_NUMBER_RE.test(line) || amount !== null };
}

/**
 * The amount a line starts with, as a span of its text: the number or range,
 * with its measure when one follows ("3¾ cups", "2 to 3 tablespoons", "1 can",
 * and "6" in "6 large eggs"). Null when the line starts with a size or with no
 * number. It is what the dish page sets in bold in the ingredient list (design 6.5).
 */
export function leadingAmount(text: string): [start: number, end: number] | null {
  const match = new RegExp(AMOUNTS_RE.source).exec(text);
  if (!match) return null;
  const start = match.index;
  const before = text.slice(0, start);
  if (!isLeading(before)) return null;
  let end = start + match[0].length;
  // "2 or 3-inch": the second number is a size, so this is no range.
  if (match[3] !== undefined && isSize(before, text.slice(end))) {
    end = start + (match[1] ?? '').length;
  }
  const after = text.slice(end);
  if (isSize(before, after)) return null;
  const unit = readUnit(after.trimStart());
  if (unit) end += after.length - after.trimStart().length + unit.word.length;
  return [start, end];
}

/** The yield line at a multiple: every number but a size ("Serves 6 to 8", "Makes 1 10-inch cheesecake"). */
export function scaleYield(line: string, multiplier: number): ScaledLine {
  if (multiplier === 1) return { text: line, asWritten: false };
  const { text, changed } = scaleText(line, multiplier, true);
  return { text, asWritten: !changed };
}

// ---------------------------------------------------------------------------
// Which ingredients a step names

/** A heading within the ingredient list: "For the crust:". */
function isHeading(line: string): boolean {
  return /:\s*$/.test(line);
}

/** Words that describe a food without naming it. */
const PLAIN = new Set(
  foodWords(
    `fresh freshly dried ground large small medium unsalted salted fine finely coarse coarsely
     extra virgin extra-virgin packed light dark whole grated chopped sliced the a an of and or
     with plus more for into`,
  ),
);
/**
 * Last words that steps usually leave off: "thyme leaves" is "the thyme",
 * "chicken thighs" is "the chicken".
 */
const TAILS = new Set(
  foodWords(
    `leaves extract puree cheese powder flakes granules
     thighs breasts drumsticks wings fillets chops cutlets steaks chuck shoulder loin tenderloin
     legs ribs`,
  ),
);
/** Words before such a last word that are not the food's name: "baking powder" is not "the baking". */
const NOT_A_NAME = new Set(
  foodWords('baking cream cottage short spare baby back flank skirt strip'),
);
/** After a food's word, these make it something done: "butter the pan", "flour a board". */
const DETERMINERS = new Set(['a', 'an', 'the', 'your', 'each', 'both', 'every']);
/** Before it, these do: "then butter the pan", "lightly oil the grates". */
const BEFORE_ACTION = new Set(['and', 'then', 'to', 'lightly', 'generously', 'liberally', 'well']);

interface Named {
  index: number;
  /** Only a line with an amount is shown at a step; the others still take part in the choosing. */
  shown: boolean;
  /** Every word of the food, to tell the same food listed twice. */
  food: string;
  /**
   * The foods the line offers ("milk or buttermilk" is two): each one's words,
   * in the singular and without describing words, and the words a step may
   * name it by: its main (last) word, and for a tail word the one before it.
   */
  choices: { words: string[]; names: string[] }[];
  divided: boolean;
}

function readNamed(line: string, index: number): Named | null {
  if (isHeading(line)) return null;
  const read = readIngredient(line, { water: true });
  if (!read) return null;
  const choices: Named['choices'] = [];
  // "short- or medium-grain rice" is one food.
  for (const part of read.food
    .replace(/-\s+(?:and|or)\s+/gi, '-')
    .split(/\s+(?:and\/or|and|or)\s+|\//i)) {
    const words = foodWords(part).filter((w) => !PLAIN.has(w) && !/^[\d-]+$/.test(w));
    const head = words[words.length - 1];
    if (!head) continue;
    const before = words[words.length - 2];
    const alt = TAILS.has(head) && before && !NOT_A_NAME.has(before) ? before : null;
    choices.push({ words, names: alt ? [head, alt] : [head] });
  }
  if (choices.length === 0) return null;
  return {
    index,
    shown: read.amount !== null,
    food: choices.map((c) => c.words.join(' ')).join(' | '),
    choices,
    divided: /\bdivided\b/i.test(line),
  };
}

interface StepWord {
  word: string;
  /** It follows "remaining" or "the rest of the": what is left of something already measured. */
  leftover: boolean;
  /** It is something done, not something named: "butter the pan". */
  action: boolean;
}

/** A step's words, in the singular, as the ingredients' are. */
function stepWords(text: string): StepWord[] {
  const out: StepWord[] = [];
  for (const sentence of text.split(/[.;:!?]+/)) {
    let opening = true;
    for (const clause of sentence.split(/[,()[\]—–]+/)) {
      const words = foodWords(clause);
      const before = (i: number) => (i === 0 ? null : words[i - 1]);
      const doing = (i: number) =>
        DETERMINERS.has(words[i + 1] ?? '') && (i === 0 || BEFORE_ACTION.has(before(i) ?? ''));
      // "Remaining" reaches the next two words, past any number: "the
      // remaining 2 tablespoons butter", "the rest of the melted butter".
      let reach = 0;
      words.forEach((word, i) => {
        if (word === 'remaining') reach = 2;
        else if (word === 'rest' && words[i + 1] === 'of') reach = 4;
        else {
          // "Butter and flour a pan": the sentence's first word is done too.
          const first = opening && i === 0 && words[1] === 'and' && doing(2);
          out.push({ word, leftover: reach > 0, action: first || doing(i) });
          if (reach > 0 && !/^\d+$/.test(word) && !readUnit(word)) reach -= 1;
        }
      });
      if (words.length > 0) opening = false;
    }
  }
  return out;
}

/**
 * For each step, the ingredient lines it names, as indexes into
 * `ingredients`, in the list's order (design section 5, Cooking amounts).
 * A line is given to the first step that names it, and to every step that
 * names it when it says "divided".
 */
export function stepIngredients(ingredients: string[], steps: string[]): number[][] {
  const named = ingredients.map(readNamed).filter((n): n is Named => n !== null);
  const used = new Set<number>();
  return steps.map((text) => {
    const words = stepWords(text);
    const has = new Set(words.map((w) => w.word));
    const mentions = new Set(words.filter((w) => !w.leftover && !w.action).map((w) => w.word));
    // Ingredients the step names, grouped by the word it names them with.
    const groups = new Map<string, { ing: Named; score: number; whole: boolean }[]>();
    for (const ing of named) {
      if (used.has(ing.index) && !ing.divided) continue;
      let name: string | undefined;
      let score = 0;
      let whole = false;
      for (const choice of ing.choices) {
        const by = choice.names.find((n) => mentions.has(n));
        if (!by) continue;
        name ??= by;
        const count = choice.words.filter((w) => has.has(w)).length;
        score = Math.max(score, count);
        whole ||= count === choice.words.length;
      }
      if (!name) continue;
      groups.set(name, [...(groups.get(name) ?? []), { ing, score, whole }]);
    }
    const here: number[] = [];
    for (const group of groups.values()) {
      // Sharing a word: the one more of whose words the step has ("bell
      // pepper", not "black pepper"); when that is a tie, those it names in
      // full ("celery", not "celery leaves"), if any of them has an amount.
      const best = Math.max(...group.map((g) => g.score));
      const top = group.filter((g) => g.score === best);
      const whole = top.filter((g) => g.whole);
      const winners = whole.some((g) => g.ing.shown) ? whole : top;
      // The same food listed twice (butter for the crust, butter for the
      // topping): the first not yet named, in the list's order.
      const seen = new Set<string>();
      for (const { ing } of winners) {
        if (seen.has(ing.food)) continue;
        seen.add(ing.food);
        used.add(ing.index);
        // A line without an amount takes its turn, but is never shown.
        if (ing.shown) here.push(ing.index);
      }
    }
    return here.sort((a, b) => a - b);
  });
}

/** Whether a step's own words include an amount ("1 tablespoon of the butter"), which no multiple changes. */
export function hasOwnAmount(step: string): boolean {
  for (const match of step.matchAll(AMOUNTS_RE)) {
    const end = match.index + match[0].length;
    const before = step.slice(0, match.index);
    const after = step.slice(end);
    if (/[a-z]$/i.test(before) || isSize(before, after)) continue;
    if (readUnit(after.trimStart())?.unit.kind === 'measure') return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// A recipe set out for cooking

/** A line of the ingredient list, or the same line under a step that names it. */
export interface StepNeed extends ScaledLine {
  /** Where its amount is in `text` (`leadingAmount`), or null. */
  amount: [start: number, end: number] | null;
}

export interface CookingIngredient extends StepNeed {
  /** A heading within the list ("For the crust:"), not an ingredient. */
  heading: boolean;
}

export interface CookingStep {
  /** The name of the step section this step opens, or null. */
  section: string | null;
  text: string;
  /** The ingredient lines the step names, at the multiple. */
  needs: StepNeed[];
  /** Its own words include an amount and the recipe is multiplied: that amount is still the recipe's. */
  ownAmount: boolean;
}

export interface CookingRecipe {
  /** Whether a multiple applies: the recipe has an ingredient list. */
  scalable: boolean;
  /** The yield line at the multiple, or null. */
  recipeYield: ScaledLine | null;
  /** The ingredient list at the multiple, headings included; empty when there is none. */
  ingredients: CookingIngredient[];
  /** How many of them are ingredients. */
  ingredientCount: number;
  /** The steps, numbered straight through by the caller; empty when there are none. */
  steps: CookingStep[];
  /** Free-text instructions, shown as written, or null. */
  text: string | null;
}

/**
 * A stored recipe set out for cooking at a multiple (design 6.12). A recipe
 * without an ingredient list is not multiplied, whatever `multiplier` says.
 */
export function cookingRecipe(recipe: Recipe, multiplier: number): CookingRecipe {
  const lines = recipe.recipeIngredient ?? [];
  const scalable = lines.length > 0;
  const m = scalable ? multiplier : 1;
  const ins = recipe.recipeInstructions;

  const flat: { section: string | null; text: string }[] = [];
  if (Array.isArray(ins)) {
    for (const item of ins) {
      if (item['@type'] === 'HowToStep') flat.push({ section: null, text: item.text });
      else {
        item.itemListElement.forEach((step, i) =>
          flat.push({ section: i === 0 ? item.name : null, text: step.text }),
        );
      }
    }
  }
  const ingredients = lines.map((line): CookingIngredient => {
    const scaled = scaleIngredient(line, m);
    const heading = isHeading(line);
    return { ...scaled, heading, amount: heading ? null : leadingAmount(scaled.text) };
  });
  const uses = stepIngredients(
    lines,
    flat.map((s) => s.text),
  );
  return {
    scalable,
    recipeYield: recipe.recipeYield ? scaleYield(recipe.recipeYield, m) : null,
    ingredients,
    ingredientCount: ingredients.filter((i) => !i.heading).length,
    steps: flat.map((s, i) => ({
      ...s,
      needs: (uses[i] ?? []).flatMap((ix) => {
        const line = ingredients[ix];
        if (!line) return [];
        const { text, asWritten, amount } = line;
        return [{ text, asWritten, amount }];
      }),
      ownAmount: m !== 1 && hasOwnAmount(s.text),
    })),
    text: typeof ins === 'string' ? ins : null,
  };
}
