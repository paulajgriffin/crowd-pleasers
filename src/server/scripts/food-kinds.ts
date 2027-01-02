/**
 * pnpm db:food-kinds           what the kinds of food find in the household's own recipes
 * pnpm db:food-kinds --all     also every food in no kind, not only those in two dishes or more
 *
 * For search by ingredient (design section 5, Kinds of food): "cheese" finds
 * cheddar because a list in src/shared/food-kinds.ts says so. This reads every
 * dish's ingredient list and prints the foods each kind finds there, and the
 * foods in no kind, most used first, so that a food the list misses ("cotija")
 * or has wrong can be seen. Most foods belong to no kind (salt, olive oil,
 * garlic): look for the ones that should. To change the list, edit that file.
 *
 * Foods are shown in the singular, as the search compares them. It changes
 * nothing, and the app can stay running.
 */
import { foodKindsReport } from '../../shared/food-kinds';
import { readIngredient } from '../../shared/groceries';
import { loadConfig } from '../config';
import { openDb } from '../db/client';
import { dish } from '../db/schema';

const all = process.argv.slice(2).includes('--all');
const db = openDb(loadConfig().dbPath);
const dishes = db.select({ recipe: dish.recipe }).from(dish).all();
const lists = dishes
  .map((d) => d.recipe?.recipeIngredient ?? [])
  .filter((lines) => lines.length > 0);
const report = foodKindsReport(
  lists.map((lines) =>
    lines.flatMap((line) => {
      const food = readIngredient(line)?.food.trim();
      return food ? [food] : [];
    }),
  ),
);

const times = (n: number) => (n === 1 ? '' : ` ×${n}`);
const row = (foods: { food: string; dishes: number }[]) =>
  foods.map((f) => `${f.food}${times(f.dishes)}`).join(', ');

console.log(
  `${dishes.length} dishes, ${lists.length} with an ingredient list to look in ` +
    `(${dishes.length - lists.length} without).`,
);
console.log('\nWhat each kind finds (×2: in two dishes):');
const width = Math.max(...report.kinds.map((k) => k.key.length));
for (const kind of report.kinds) {
  console.log(`  ${kind.key.padEnd(width)}  ${row(kind.foods) || '(nothing)'}`);
}
const shown = all ? report.none : report.none.filter((f) => f.dishes > 1);
console.log(
  `\nIn no kind: ${report.none.length} foods` +
    (all ? ':' : `, ${shown.length} of them in two dishes or more (--all shows every one):`),
);
for (const f of shown) console.log(`  ${f.food}${times(f.dishes)}`);
