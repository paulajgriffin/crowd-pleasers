/**
 * Suggested dishes (design section 5, Suggestions): the dishes the household
 * is most likely to cook next, for the desktop Plan's recipe box (design 6.1).
 *
 * Every dish gets one score, the sum of three parts: never had, shares a fresh
 * food with the plan, liked and rested. The dishes scoring enough are
 * suggested, highest first, each with the part that gave it the most points as
 * its reason. Worked out from the rows whenever they are shown, never stored.
 *
 * The numbers are a first pass, fixed here (design section 5, The score).
 */
import { addDays, daysBetween, formatAgo, formatMonthDay, formatWeekdayLong } from './dates';
import {
  foodWords,
  GROCERY_DAYS,
  readIngredient,
  shopSection,
  type ShopSection,
} from './groceries';
import {
  SUGGESTIONS_MAX,
  type CookRow,
  type IsoDate,
  type SuggestionPart,
  type SuggestionReason,
} from './types';

// ---------------------------------------------------------------------------
// The numbers

/** Never had: the points on the day a dish is added. */
export const NEVER_POINTS = 3;
/** Never had: the points halve every this many days after. */
export const NEVER_HALF_LIFE_DAYS = 14;

/** Shares a food with the plan: the most points. */
export const SHARES_POINTS = 2;
/** The plan a food is shared with: today and the days after it that Groceries can shop for. */
export const SHARES_PLAN_DAYS = GROCERY_DAYS;
/** Only fresh food counts: it is bought in amounts a recipe often does not use up. */
export const FRESH_SECTIONS: readonly ShopSection[] = ['produce', 'meat', 'dairy'];
/** A food most dishes use is not counted: one used by more than this share of the dishes with a list… */
export const STAPLE_OVER_SHARE = 1 / 5;
/** …and by at least this many of them, so a small collection has no staples. */
export const STAPLE_MIN_DISHES = 5;
/** A shared food is worth this divided by the number of dishes that use it. */
export const SHARED_FOOD_WORTH = 2;

/** Liked and rested: the most points. */
export const RESTED_POINTS = 3;
/** Nothing until this many days after the dish was last had… */
export const RESTED_FROM_DAYS = 14;
/** …rising evenly to full at this many. */
export const RESTED_FULL_DAYS = 42;
/** A dish average of this or less is nothing… */
export const LIKED_FROM = 3;
/** …and this is full, evenly between. */
export const LIKED_FULL = 5;
/** A dish that was had and never rated counts as this. */
export const UNRATED_AVERAGE = 4;

/** A dish had on any of this many days before today is not suggested. */
export const HAD_LATELY_DAYS = 7;
/** A dish is suggested from this score. */
export const SUGGEST_FROM = 1;

/** Scores this close are equal: sums of fractions are not exact. */
const NEAR = 1e-9;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

// ---------------------------------------------------------------------------
// The three parts

/**
 * Never had: full on the day the dish is added, halving every 14 days after.
 * For a dish that has been had the part is nothing (`suggestDishes` sees to that).
 */
export function neverPoints(addedOn: IsoDate, today: IsoDate): number {
  const age = Math.max(0, daysBetween(addedOn, today));
  return NEVER_POINTS * 0.5 ** (age / NEVER_HALF_LIFE_DAYS);
}

/**
 * Liked and rested, for a dish last had on `lastHad`: nothing until 14 days
 * after, rising evenly to full at 42, multiplied by how well it is liked (its
 * dish average: 3.0 or less is nothing, 5.0 full; unrated counts as 4.0).
 */
export function restedPoints(lastHad: IsoDate, today: IsoDate, average: number | null): number {
  const since = daysBetween(lastHad, today);
  const rested = clamp01((since - RESTED_FROM_DAYS) / (RESTED_FULL_DAYS - RESTED_FROM_DAYS));
  const liked = clamp01(((average ?? UNRATED_AVERAGE) - LIKED_FROM) / (LIKED_FULL - LIKED_FROM));
  return RESTED_POINTS * rested * liked;
}

/**
 * When two foods are the same, as the grocery list has it (design section 5,
 * Grocery list): their words match, ignoring case and plurals.
 */
export const sameFoodKey = (food: string): string => foodWords(food).join(' ');

/** The food as its recipe writes it, without the capital a line that starts with it gave it. */
function asWritten(line: string, food: string): string {
  const startsLine = line.replace(/^[\s\-•*–]+/, '').startsWith(food);
  return startsLine ? food.charAt(0).toLowerCase() + food.slice(1) : food;
}

/**
 * The fresh foods of an ingredient list, by key, each as the recipe writes
 * it: the foods in the Produce, Meat and seafood, and Dairy and eggs sections.
 */
export function freshFoods(
  ingredients: readonly string[],
  foodKey: (food: string) => string = sameFoodKey,
): Map<string, string> {
  const foods = new Map<string, string>();
  for (const line of ingredients) {
    const read = readIngredient(line);
    if (!read || !FRESH_SECTIONS.includes(shopSection(read.food, read.unit))) continue;
    const key = foodKey(read.food);
    if (key && !foods.has(key)) foods.set(key, asWritten(line, read.food));
  }
  return foods;
}

// ---------------------------------------------------------------------------
// Scoring

/** What the rules need to know of a dish. */
export interface SuggestionCandidate {
  id: string;
  name: string;
  /** When the dish was added: of two equal scores, the later is first. */
  createdAt: string;
  /** The day it was added, in the household's calendar. */
  addedOn: IsoDate;
  archived: boolean;
  /** Its recipe's ingredient lines; empty when it has none. */
  ingredients: readonly string[];
  /** The dish average (design section 5, Derived values); null with no ratings. */
  average: number | null;
}

export interface Suggestion<T> {
  dish: T;
  /** The sum of the three parts. Never shown, and not in the contract. */
  score: number;
  points: Record<SuggestionPart, number>;
  reason: SuggestionReason;
}

export interface SuggestionOptions {
  /**
   * When two foods are the same. The grocery list's rule unless given; a
   * parameter so that another (a food's main word, design section 13) can be
   * tried on the household's recipes without changing what the app does.
   */
  foodKey?: (food: string) => string;
}

/**
 * Every dish that may be suggested, with its score, highest first; with equal
 * scores the dish added more recently, then by name. Left out: an archived
 * dish, a dish on the Plan today or later, and a dish had on any of the seven
 * days before today.
 *
 * `cooks` are all of the household's: a dish is **had** on every day before
 * today that it was on the Plan, whether or not anyone rated it.
 */
export function scoreDishes<T extends SuggestionCandidate>(
  dishes: readonly T[],
  cooks: readonly Pick<CookRow, 'dishId' | 'date' | 'position'>[],
  today: IsoDate,
  { foodKey = sameFoodKey }: SuggestionOptions = {},
): Suggestion<T>[] {
  // Had, and planned.
  const lastHad = new Map<string, IsoDate>();
  const planned = new Set<string>();
  for (const cook of cooks) {
    if (cook.date >= today) planned.add(cook.dishId);
    else if ((lastHad.get(cook.dishId) ?? '') < cook.date) lastHad.set(cook.dishId, cook.date);
  }

  // Each dish's fresh foods, and how many of the household's dishes use each.
  const foodsOf = new Map<string, Map<string, string>>();
  const uses = new Map<string, number>();
  let withList = 0;
  for (const dish of dishes) {
    if (dish.ingredients.length === 0) continue;
    const foods = freshFoods(dish.ingredients, foodKey);
    foodsOf.set(dish.id, foods);
    if (dish.archived) continue;
    withList += 1;
    for (const key of foods.keys()) uses.set(key, (uses.get(key) ?? 0) + 1);
  }
  const usedBy = (key: string) => uses.get(key) ?? 0;
  const isStaple = (key: string) =>
    usedBy(key) >= STAPLE_MIN_DISHES && usedBy(key) > withList * STAPLE_OVER_SHARE;

  // The first day of the plan ahead that each food is on, in the days' order.
  const until = addDays(today, SHARES_PLAN_DAYS - 1);
  const plannedFood = new Map<string, IsoDate>();
  const ahead = cooks
    .filter((c) => c.date >= today && c.date <= until)
    .sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position);
  for (const cook of ahead) {
    for (const key of foodsOf.get(cook.dishId)?.keys() ?? []) {
      if (!plannedFood.has(key)) plannedFood.set(key, cook.date);
    }
  }

  const scored: Suggestion<T>[] = [];
  for (const dish of dishes) {
    if (dish.archived || planned.has(dish.id)) continue;
    const last = lastHad.get(dish.id) ?? null;
    if (last && daysBetween(last, today) <= HAD_LATELY_DAYS) continue;

    // The foods it shares with the plan, the one fewest dishes use first.
    const shared = [...(foodsOf.get(dish.id) ?? [])]
      .filter(([key]) => plannedFood.has(key) && !isStaple(key))
      .map(([key, food]) => ({ key, food, usedBy: Math.max(1, usedBy(key)) }))
      .sort((a, b) => a.usedBy - b.usedBy);
    const share = clamp01(shared.reduce((sum, f) => sum + SHARED_FOOD_WORTH / f.usedBy, 0));

    const points: Record<SuggestionPart, number> = {
      never: last ? 0 : neverPoints(dish.addedOn, today),
      shares: SHARES_POINTS * share,
      rested: last ? restedPoints(last, today, dish.average) : 0,
    };

    // The reason is the part with the most points; a shared food only when it gave more.
    const first = shared[0];
    const own: SuggestionReason = last
      ? { part: 'rested', lastHad: last }
      : { part: 'never', addedOn: dish.addedOn };
    const reason: SuggestionReason =
      first && points.shares > points[own.part] + NEAR
        ? {
            part: 'shares',
            foods: shared.slice(0, 2).map((f) => f.food),
            date: plannedFood.get(first.key)!,
          }
        : own;

    scored.push({ dish, score: points.never + points.shares + points.rested, points, reason });
  }

  return scored.sort((a, b) => {
    if (Math.abs(a.score - b.score) > NEAR) return b.score - a.score;
    return (
      b.dish.createdAt.localeCompare(a.dish.createdAt) ||
      a.dish.name.localeCompare(b.dish.name, undefined, { sensitivity: 'base' })
    );
  });
}

/**
 * The suggested dishes (design section 5, Which dishes are suggested): those
 * scoring 1.0 or more, highest first, at most 12.
 */
export function suggestDishes<T extends SuggestionCandidate>(
  dishes: readonly T[],
  cooks: readonly Pick<CookRow, 'dishId' | 'date' | 'position'>[],
  today: IsoDate,
  options?: SuggestionOptions,
): Suggestion<T>[] {
  return scoreDishes(dishes, cooks, today, options)
    .filter((s) => s.score >= SUGGEST_FROM - NEAR)
    .slice(0, SUGGESTIONS_MAX);
}

// ---------------------------------------------------------------------------
// The reason's line

/**
 * A suggested dish's line, as parts the page can draw: the dish average first
 * when there is one to show, then the words, with each shared food apart so
 * it can be picked out.
 */
export interface SuggestionLine {
  /** Drawn as a score before the words: a liked and rested dish that has ratings. */
  average: number | null;
  words: (string | { food: string })[];
}

/** The planned dinner a food is shared with, by its day: it is in sight beside the box. */
function dinnerOn(date: IsoDate, today: IsoDate): string {
  const ahead = daysBetween(today, date);
  if (ahead <= 0) return 'tonight’s dinner';
  if (ahead < 7) return `${formatWeekdayLong(date)}’s dinner`;
  return `the dinner on ${formatMonthDay(date)}`;
}

/**
 * The line a suggested dish shows (design section 5, The reason). It says what
 * is true of the dish: never its score, never "recommended". `average` is the
 * dish average, used for a liked and rested dish.
 *
 *   never   "Added today", "Added yesterday", "Added 3 days ago", "Added 4 weeks ago"
 *   shares  "Uses fresh basil and onion, like tonight’s dinner"
 *           ("Wednesday’s dinner", "the dinner on Dec 16")
 *   rested  "★ 4.3 · last had 5 weeks ago"; never rated, "Last had 5 weeks ago"
 */
export function suggestionLine(
  reason: SuggestionReason,
  today: IsoDate,
  average: number | null = null,
): SuggestionLine {
  switch (reason.part) {
    case 'never':
      return { average: null, words: [`Added ${formatAgo(reason.addedOn, today)}`] };
    case 'shares': {
      const foods = reason.foods.flatMap((food, i) => (i === 0 ? [{ food }] : [' and ', { food }]));
      return {
        average: null,
        words: ['Uses ', ...foods, `, like ${dinnerOn(reason.date, today)}`],
      };
    }
    case 'rested': {
      const ago = formatAgo(reason.lastHad, today);
      return average == null
        ? { average: null, words: [`Last had ${ago}`] }
        : { average, words: [`last had ${ago}`] };
    }
  }
}

/** The line as plain text: "★ 4.3 · last had 5 weeks ago". */
export function suggestionLineText(line: SuggestionLine): string {
  const words = line.words.map((w) => (typeof w === 'string' ? w : w.food)).join('');
  return line.average == null ? words : `★ ${line.average.toFixed(1)} · ${words}`;
}
