/**
 * pnpm db:assign-tags           list the dishes it would give tags to, with the tags each would get
 * pnpm db:assign-tags --write   give them
 *
 * For dishes from before the app gave tags (design section 5, Tags, Dishes
 * added before tags), of two kinds:
 *
 * - those never given tags at all, which get every tag the rules give;
 * - those given their tags before there were diets (2026-12-22), which keep
 *   what they have and get the diets the rules give.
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
const beforeDiets = dishesBeforeDiets(db);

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

if (never.length === 0 && beforeDiets.length === 0) {
  console.log('Every dish has been given its tags.');
} else {
  if (never.length > 0) {
    console.log(`Never given tags: ${never.length} dishes${noneNote(never, 'tag')}`);
    show(never);
  }
  if (beforeDiets.length > 0) {
    if (never.length > 0) console.log('');
    console.log(
      `Given tags before there were diets: ${beforeDiets.length} dishes${noneNote(beforeDiets, 'diet')}`,
    );
    show(beforeDiets);
  }
  if (!write) {
    console.log('\nNothing was changed. To give them these tags:\n  pnpm db:assign-tags --write');
  } else {
    // A snapshot before the first change (design section 9, Backups).
    const snapshot = takeSnapshot(db.$client, config, 'before-assign-tags');
    if (snapshot) console.log(`\n(saved the data first as snapshot ${snapshot.name})`);
    const now = new Date().toISOString();
    const total = never.length + beforeDiets.length;
    const done =
      never.filter((d) => assignIfUnassigned(db, d.id, now)).length +
      beforeDiets.filter((d) => assignDietsIfBefore(db, d.id, now)).length;
    console.log(`\nGave ${done} of ${total} dishes their tags.`);
    if (done < total) {
      console.log(`${total - done} were saved in the app meanwhile and left alone.`);
    }
  }
}
db.$client.close();
