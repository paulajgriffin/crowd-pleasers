/**
 * Pasted recipe text (design section 5, Pasted recipe text; 6.6): text pasted
 * into the dish form's recipe box, read into the recipe layout by fixed rules,
 * built on the grocery reader. No model of any kind.
 *
 * Pasted recipes nearly always come in one order: a title and some lines about
 * the dish, then the ingredients as short lines, most with an amount, then the
 * steps as sentences or paragraphs, sometimes with notes after. Each line keeps
 * its own words: lines are placed in a part and lose a leading number or
 * bullet, never reworded, joined, split or reordered.
 *
 * Pure, so the form and the tests always agree.
 */
import { leadingAmount } from './cooking';
import { parseMinutes } from './details';
import { recipeFromText, yieldLine } from './recipe';

/** What the rules read from pasted text. */
export interface PastedReading {
  /** The recipe in the form's layout (design 6.6), which Save stores as structured JSON-LD. */
  text: string;
  /** The title the text starts with, trimmed like a page's, when there is one. */
  title: string | null;
  /** Lines placed nowhere, in order: the title, an introduction, notes. */
  leftOut: string[];
  ingredients: number;
  steps: number;
  totalMinutes: number | null;
  handsOnMinutes: number | null;
  author: string | null;
}

const INGREDIENTS_HEADING = /^(?:ingredients?|you(?:'|’)ll need|what you(?:'|’)ll need)\s*:?$/i;
const STEPS_HEADING = /^(?:steps|method|instructions|directions|preparation)\s*:?$/i;
/** A notes heading after the steps: the recipe ends there. */
const NOTES_HEADING = /^(?:notes?|tips?|cook(?:'|’)?s notes?|recipe notes?)\s*:?$/i;
/** What goes on the table with the dish: an ingredient line, however long. */
const SERVING =
  /^(?:to serve|for serving|to garnish|for (?:the )?garnish|garnish(?:es)?|toppings?|for topping)\s*:/i;
const BULLET = /^(?:[-–•*▢□☐◦·]\s*|\d+\s*[.)]\s+)/;
const STEP_NUMBER = /^(?:step\s*)?\d+\s*[.):]\s+/i;
/** A yield line with no colon: "Serves 4", "Makes 2 loaves". */
const YIELD_LINE = /^(?:serves|makes|yields?)\b/i;

/** "Label: value" pairs, one or several to a line. */
const LABEL =
  /(servings|serves|yields?|makes|total time|ready in|time|prep(?:aration)? time|prep|active time|hands[- ]on time|cook(?:ing)? time|bake time|recipe by|author|by|source|adapted from)\s*:\s*/gi;
type LabelKind = 'yield' | 'total' | 'handsOn' | 'cook' | 'author' | 'source';
function labelKind(label: string): LabelKind {
  const l = label.toLowerCase();
  if (/^(?:servings|serves|yields?|makes)$/.test(l)) return 'yield';
  if (/^(?:total time|ready in|time)$/.test(l)) return 'total';
  if (/^(?:cook|bake)/.test(l)) return 'cook';
  if (/^(?:recipe by|author|by)$/.test(l)) return 'author';
  if (/^(?:source|adapted from)$/.test(l)) return 'source';
  return 'handsOn';
}

const words = (line: string) => line.split(/\s+/).filter(Boolean).length;
const unbulleted = (line: string) => line.replace(BULLET, '').trim();

/** Minutes from "40 minutes", "1 hour 15 minutes", "1 hr 30 mins", "1:30". */
function minutes(text: string): number | null {
  const t = text
    .toLowerCase()
    .replace(/\band\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const direct = parseMinutes(t);
  if (direct) return direct;
  const h = /(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\b/.exec(t);
  const m = /(\d+)\s*(?:m|min|mins|minutes?)\b/.exec(t);
  if (!h && !m) return null;
  return Math.round(Number(h?.[1] ?? 0) * 60 + Number(m?.[1] ?? 0)) || null;
}

/** Written as a title: two or more longer words, every one capitalised ("Cup of Tea Cake"). */
function titleCase(line: string): boolean {
  const long = line.split(/[\s-]+/).filter((w) => w.length > 3);
  return long.length >= 2 && long.every((w) => /^\p{Lu}/u.test(w));
}

/**
 * Starts with an amount the grocery list reads, or a number in words before a
 * food ("two eggs", "a pinch of salt"; not "Three-Bean Chili" or "Two Bean
 * Salad", which are titles). A measure word alone is not enough: "Stick it all
 * in a pot" is a step.
 */
function hasAmount(line: string): boolean {
  const l = unbulleted(line);
  if (leadingAmount(l) !== null) return true;
  if (titleCase(l)) return false;
  return (
    /^(?:[Aa]n?|[Oo]ne|[Tt]wo|[Tt]hree|[Hh]alf)\s+\p{Ll}/u.test(l) ||
    /^(?:pinch|dash|handful|juice of|zest of)\s/i.test(l)
  );
}

/** Reads like an ingredient: an amount, or a short phrase that is no sentence. */
function ingredientLike(line: string): boolean {
  const l = unbulleted(line);
  // After an amount a full stop is an abbreviation ("¼ tsp. Diamond Crystal salt").
  if (hasAmount(l)) return words(l) <= 40;
  if (words(l) > 25 || /[.!?]\s+[A-Z]/.test(l)) return false;
  if (l.startsWith('(')) return true; // the end of the line before, split in two
  if (/[.!]$/.test(l) && words(l) >= 4) return false;
  return words(l) <= 14 && !/:$/.test(l);
}

/** Reads like a step: numbered, long, or a sentence. */
function stepLike(line: string): boolean {
  if (STEP_NUMBER.test(line)) return true;
  const l = unbulleted(line);
  return words(l) >= 9 || (/[.!]$/.test(l) && words(l) >= 4);
}

/** A heading within the ingredients or the steps: "For the crust:", "Filling:". */
const isHeading = (line: string) =>
  words(line) <= 6 && (/:$/.test(line) || /^for (?:the )?\w/i.test(line)) && !hasAmount(line);

/** A line that says how much without an amount: "Olive oil, as needed", "Salt to taste". */
const SAYS_HOW_MUCH = /,\s*(?:for|as needed|to taste)\b|\(optional\)|\bto taste$/i;

/** A title as a page's is trimmed: no site after " | ", no "Recipe" at either end. */
function trimTitle(line: string): string {
  return line
    .replace(/\s+\|.*$/, '')
    .replace(/^recipes?\s*:?\s+/i, '')
    .replace(/\s+recipes?$/i, '')
    .trim();
}

/**
 * Reads pasted text into the recipe layout, or gives null when it is not a
 * recipe to the rules: no Ingredients heading and fewer than two ingredient
 * lines with an amount (design section 5, "Not read at all").
 */
export function readPastedRecipe(pasted: string): PastedReading | null {
  let yieldText: string | null = null;
  let total: number | null = null;
  let handsOn: number | null = null;
  let cook: number | null = null;
  let author: string | null = null;
  const leftOut: string[] = [];

  // Label lines and yield lines first, wherever they are; headings mark the parts.
  const body: string[] = [];
  let ingredientsAt = -1;
  let stepsAt = -1;
  for (const raw of pasted.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (line === '') continue;
    const labels = [...line.matchAll(LABEL)];
    if (labels.length > 0 && labels[0]!.index === 0) {
      for (let i = 0; i < labels.length; i++) {
        const label = labels[i]!;
        const start = label.index + label[0].length;
        const value = line.slice(start, labels[i + 1]?.index ?? line.length).trim();
        if (!value) continue;
        const kind = labelKind(label[1]!);
        if (kind === 'yield') yieldText ??= yieldLine(value);
        else if (kind === 'total') total ??= minutes(value);
        else if (kind === 'handsOn') handsOn ??= minutes(value);
        else if (kind === 'cook') cook ??= minutes(value);
        else if (kind === 'author') author ??= value;
        // A source names a site or a book, not an author: left out.
        else leftOut.push(`${label[1]}: ${value}`);
      }
      continue;
    }
    if (yieldText === null && YIELD_LINE.test(line) && words(line) <= 12) {
      yieldText = yieldLine(line);
      continue;
    }
    if (ingredientsAt < 0 && INGREDIENTS_HEADING.test(line)) ingredientsAt = body.length;
    else if (stepsAt < 0 && STEPS_HEADING.test(line)) stepsAt = body.length;
    else body.push(line);
  }
  if (total === null && handsOn !== null && cook !== null) total = handsOn + cook;

  // Where the ingredients start and end.
  let start: number;
  let end: number;
  if (ingredientsAt >= 0) {
    start = ingredientsAt;
    end = stepsAt > ingredientsAt ? stepsAt : body.length;
    if (stepsAt < ingredientsAt) {
      // No steps heading after it: the ingredients end at the first line that reads as a step.
      const firstStep = body.findIndex((l, i) => i >= start && stepLike(l) && !hasAmount(l));
      if (firstStep >= 0) end = firstStep;
    }
  } else {
    // The longest run of ingredient-like lines (headings inside it allowed)
    // that has at least two lines with an amount.
    let best = { start: 0, end: 0, amounts: 0 };
    for (let i = 0; i < body.length; i++) {
      let j = i;
      let amounts = 0;
      while (j < body.length && (ingredientLike(body[j]!) || isHeading(body[j]!))) {
        if (hasAmount(body[j]!)) amounts++;
        j++;
      }
      // It starts at its first amount, heading, or line that says how much, so a
      // title or a byline above it is not an ingredient.
      let k = i;
      while (k < j && !hasAmount(body[k]!) && !isHeading(body[k]!) && !SAYS_HOW_MUCH.test(body[k]!))
        k++;
      if (amounts >= 2 && amounts > best.amounts) best = { start: k, end: j, amounts };
      i = Math.max(i, j - 1);
    }
    if (best.amounts < 2) return null;
    start = best.start;
    end = stepsAt >= 0 ? Math.min(best.end, stepsAt) : best.end;
    // A heading at the end belongs to the steps.
    while (end > start && isHeading(body[end - 1]!)) end--;
    // So does a line with no amount just before a numbered step ("Crust", then "1. Rub…").
    if (end > start + 1 && !hasAmount(body[end - 1]!) && STEP_NUMBER.test(body[end] ?? '')) end--;
  }
  // A serving line just after the ingredients is one of them.
  while (end < body.length && (stepsAt < 0 || end < stepsAt) && SERVING.test(body[end]!)) end++;

  // Before the ingredients: the title and an introduction.
  const before = body.slice(0, start);
  const first = before[0];
  const title =
    first !== undefined &&
    words(first) <= 12 &&
    !/[.!?:]$/.test(first) &&
    !hasAmount(first) &&
    trimTitle(first) !== ''
      ? trimTitle(first)
      : null;
  leftOut.unshift(...before);

  const ingredients: string[] = [];
  for (const line of body.slice(start, end)) {
    const item = unbulleted(line);
    if (item) ingredients.push(item);
  }
  if (ingredientsAt < 0 && ingredients.filter(hasAmount).length < 2) return null;

  // After: the steps, one per line or paragraph; short lines become section headings.
  const steps: string[] = [];
  let stepCount = 0;
  let inNotes = false;
  for (const line of body.slice(Math.max(end, stepsAt))) {
    const t = unbulleted(line.replace(STEP_NUMBER, ''));
    if (!t) continue;
    if (inNotes || (stepCount > 0 && (NOTES_HEADING.test(t) || /^notes?\b/i.test(t)))) {
      // The recipe ends at a notes heading; a single "Note: …" line is left out too.
      if (NOTES_HEADING.test(t)) inNotes = true;
      leftOut.push(t);
    } else if (isHeading(line) || (words(t) <= 4 && !/[.!]$/.test(t) && !STEP_NUMBER.test(line))) {
      steps.push(t.replace(/:$/, ''));
    } else {
      steps.push(`${++stepCount}. ${t}`);
    }
  }
  // A heading with no step straight after it is not a section: the layout needs one.
  const isStep = (s: string | undefined) => s !== undefined && /^\d+\. /.test(s);
  for (let i = steps.length - 1; i >= 0; i--) {
    if (!isStep(steps[i]) && !isStep(steps[i + 1])) leftOut.push(...steps.splice(i, 1));
  }

  const parts: string[] = [];
  if (yieldText) parts.push(yieldText);
  if (ingredients.length > 0) {
    parts.push(['Ingredients', ...ingredients.map((i) => `- ${i}`)].join('\n'));
  }
  if (stepCount > 0) parts.push(['Steps', ...steps].join('\n'));
  const text = parts.join('\n\n');

  // Only what the layout stores with its parts counts as read.
  const stored = recipeFromText(text);
  if (!stored || typeof stored.recipeInstructions === 'string') return null;

  return {
    text,
    title,
    leftOut,
    ingredients: ingredients.length,
    steps: stepCount,
    totalMinutes: total,
    handsOnMinutes: handsOn,
    author,
  };
}
