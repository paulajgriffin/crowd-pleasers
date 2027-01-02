/**
 * Search by ingredient (design section 5, Search by ingredient): how a search
 * finds a dish, by its name, by its tags and details, or by the foods in its
 * ingredient list, and the ingredients to show for a dish found by them.
 *
 * Built on the tag search (`foundBy`, `wordsNotFound` in `tags.ts`) and on the
 * grocery reader, which says what a line's food is: its amount, unit, size and
 * preparation are never searched. A word that names a kind of food also finds
 * the foods of that kind (`food-kinds.ts`): "cheese" finds cheddar.
 */
import { foodsMeantBy, isFoodMeant, mayHaveFoodMeant } from './food-kinds';
import { foodWords, plainWords, readIngredient } from './groceries';
import { foundBy, wordsNotFound } from './tags';

/**
 * An ingredient a dish was found by: the line as the recipe writes it, up to
 * the end of its food. `before` is what comes before the food ("2 ribs "),
 * and `food` the food as written ("celery").
 */
export interface FoundIngredient {
  before: string;
  food: string;
}

/** How a search found a dish, and the ingredients to show for it. */
export interface Found {
  by: 'name' | 'label' | 'ingredient';
  /** Empty unless `by` is `ingredient`. */
  foundIn: FoundIngredient[];
}

/** One word typed, as written and in the singular ("thighs", "thigh"). */
interface Typed {
  written: string;
  singular: string;
}

function typedWords(words: readonly string[]): Typed[] {
  return words.flatMap((word) => {
    const written = plainWords(word);
    const singular = foodWords(word);
    return written.map((w, i) => ({ written: w, singular: singular[i] ?? w }));
  });
}

/** Does the word typed begin one of these words? Singular and plural are one. */
function begins(typed: Typed, written: readonly string[], singular: readonly string[]): boolean {
  return (
    written.some((w) => w.startsWith(typed.written)) ||
    singular.some((w) => w.startsWith(typed.singular))
  );
}

/** The food of an ingredient line, or null: a heading, or water. */
function foodOf(line: string): string | null {
  const food = readIngredient(line)?.food.trim();
  return food ? food : null;
}

/** The line as written up to the end of its food, or the food alone when it is not there in one piece. */
function shown(line: string, food: string): FoundIngredient {
  const text = line.replace(/\s+/g, ' ').replace(/^[-•*–]\s*/, '');
  const at = text.indexOf(food);
  return at < 0 ? { before: '', food } : { before: text.slice(0, at), food };
}

/**
 * The ingredient lines that account for every one of these words, or null
 * when a word is in no line's food. A word is in a food when it begins one of
 * the food's words. The line that accounts for the most words still wanted is
 * taken first (the earliest of equals), so "chicken thighs" is found in one
 * line and not in the stock and the thighs; they are given in the recipe's order.
 */
export function foundInIngredients(
  lines: readonly string[],
  words: readonly string[],
): FoundIngredient[] | null {
  const typed = typedWords(words);
  if (typed.length === 0 || lines.length === 0) return null;

  // Which of the words each line's food has. A line is read only when one of
  // the words is somewhere in it, since reading is the slow part.
  const has = lines.map((line) => {
    if (!typed.some((t) => begins(t, plainWords(line), foodWords(line)))) return null;
    const food = foodOf(line);
    if (food === null) return null;
    const written = plainWords(food);
    const singular = foodWords(food);
    const found = new Set(typed.filter((t) => begins(t, written, singular)));
    return found.size > 0 ? { food, found } : null;
  });

  const wanted = new Set(typed);
  const taken = new Set<number>();
  while (wanted.size > 0) {
    let best = -1;
    let bestCount = 0;
    has.forEach((line, i) => {
      if (!line || taken.has(i)) return;
      const count = [...line.found].filter((t) => wanted.has(t)).length;
      if (count > bestCount) {
        best = i;
        bestCount = count;
      }
    });
    if (best < 0) return null;
    taken.add(best);
    for (const t of has[best]!.found) wanted.delete(t);
  }
  return [...taken].sort((a, b) => a - b).map((i) => shown(lines[i]!, has[i]!.food));
}

/**
 * The first ingredient line with a food of the kind these words name, or null:
 * "cheese" is found in "12 ounces cheddar", and "green onions" in "3 scallions"
 * (design section 5, Kinds of food). Only for the words taken together: one
 * word that is a kind, or all of them as one food's name. With two or more
 * words that are not one name, each is looked for as written, since "black
 * beans" and "fish sauce" are foods of their own.
 */
export function foundByKind(
  lines: readonly string[],
  words: readonly string[],
): FoundIngredient[] | null {
  const meant = foodsMeantBy(words);
  if (!meant) return null;
  for (const line of lines) {
    if (!mayHaveFoodMeant(line, meant)) continue;
    const food = foodOf(line);
    if (food !== null && isFoodMeant(food, meant)) return [shown(line, food)];
  }
  return null;
}

/**
 * How a search finds a dish, or null when it does not. By `name` when the
 * name contains the text (or there is no text). By `label` when every word
 * typed is in the name or begins a word of a tag or detail. By `ingredient`
 * when the words left over each begin a word of a food in its ingredient
 * list, or name a kind that one of its foods is of: those ingredients are
 * `foundIn`. A food that has the word itself is shown before one of its kind.
 */
export function findDish(
  dish: { name: string; labels: readonly string[]; ingredients: readonly string[] },
  q: string,
): Found | null {
  const by = foundBy(dish.name, dish.labels, q);
  if (by !== null) return { by, foundIn: [] };
  const left = wordsNotFound(dish.name, dish.labels, q);
  const foundIn = foundInIngredients(dish.ingredients, left) ?? foundByKind(dish.ingredients, left);
  return foundIn ? { by: 'ingredient', foundIn } : null;
}

/** Where a dish comes among results in order of relevance: name, tag or detail, ingredient. */
export function foundRank(by: Found['by']): number {
  return by === 'name' ? 0 : by === 'label' ? 1 : 2;
}
