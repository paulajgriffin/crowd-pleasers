/**
 * pnpm db:assign-tags           list the dishes it would give tags to, with the tags each would get
 * pnpm db:assign-tags --write   give them
 *
 * For dishes from before the app gave tags (design section 5, Tags, Dishes
 * added before tags), of three kinds:
 *
 * - those never given tags at all, which get every tag the rules give;
 * - those given their tags before there were diets (2026-12-22), which keep
 *   what they have and get the diets the rules give;
 * - those given their tags since, before the app read Gluten-free from the
 *   ingredients (2026-12-26), which keep what they have and get that one tag.
 *
 * A dish it has done is not done again. Best run after
 * `pnpm db:reread-links --write`, so that Effort has times to read and a diet
 * has what the recipe's page says. The app can stay running.
 */
import { takeSnapshot } from '../backup';
import { loadConfig } from '../config';
import { openDb } from '../db/client';
import {
  assignDietsIfBefore,
  assignIfUnassigned,
  dishesBeforeDiets,
  unassignedDishes,
  type Unassigned,
} from '../tags';

const write = process.argv.slice(2).includes('--write');
const config = loadConfig();
const db = openDb(config.dbPath);
const never = unassignedDishes(db);
const beforeDiets = dishesBeforeDiets(db, 'diets');
const beforeGlutenFree = dishesBeforeDiets(db, 'gluten-free');
const total = never.length + beforeDiets.length + beforeGlutenFree.length;

function show(list: Unassigned[]) {
  const width = Math.min(48, Math.max(...list.map((d) => d.name.length)));
  for (const d of list) {
    const tags = d.tags.map((t) => t.name).join(' · ') || '(none)';
    console.log(
      `  ${d.name.slice(0, width).padEnd(width)}  ${tags}${d.archived ? '  [archived]' : ''}`,
    );
  }
}
const noneNote = (list: Unassigned[], what: string) => {
  const none = list.filter((d) => d.tags.length === 0).length;
  return none > 0 ? ` (${none} with no ${what} to give)` : '';
};

let shown = 0;
const list = (title: string, dishes: Unassigned[], what: string) => {
  if (dishes.length === 0) return;
  if (shown++ > 0) console.log('');
  console.log(`${title}: ${dishes.length} dishes${noneNote(dishes, what)}`);
  show(dishes);
};

if (total === 0) {
  console.log('Every dish has been given its tags.');
} else {
  list('Never given tags', never, 'tag');
  list('Given tags before there were diets', beforeDiets, 'diet');
  list(
    'Given tags before Gluten-free was read from the ingredients',
    beforeGlutenFree,
    'Gluten-free',
  );
  if (!write) {
    console.log('\nNothing was changed. To give them these tags:\n  pnpm db:assign-tags --write');
  } else {
    // A snapshot before the first change (design section 9, Backups).
    const snapshot = takeSnapshot(db.$client, config, 'before-assign-tags');
    if (snapshot) console.log(`\n(saved the data first as snapshot ${snapshot.name})`);
    const now = new Date().toISOString();
    const done =
      never.filter((d) => assignIfUnassigned(db, d.id, now)).length +
      [...beforeDiets, ...beforeGlutenFree].filter((d) => assignDietsIfBefore(db, d.id, now))
        .length;
    console.log(`\nGave ${done} of ${total} dishes their tags.`);
    if (done < total) {
      console.log(`${total - done} were saved in the app meanwhile and left alone.`);
    }
  }
}
db.$client.close();
