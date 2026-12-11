/**
 * pnpm db:assign-tags           list the dishes never given tags, with the tags each would get
 * pnpm db:assign-tags --write   give them their tags
 *
 * For dishes added before there were tags (design section 5, Tags, Dishes
 * added before tags). A dish it has done is not done again. Best run after
 * `pnpm db:reread-links --write`, so that Effort has times to read. The app
 * can stay running.
 */
import { takeSnapshot } from '../backup';
import { loadConfig } from '../config';
import { openDb } from '../db/client';
import { assignIfUnassigned, unassignedDishes } from '../tags';

const write = process.argv.slice(2).includes('--write');
const config = loadConfig();
const db = openDb(config.dbPath);
const list = unassignedDishes(db);

if (list.length === 0) {
  console.log('Every dish has been given its tags.');
} else {
  const width = Math.min(48, Math.max(...list.map((d) => d.name.length)));
  for (const d of list) {
    const tags = d.tags.map((t) => t.name).join(' · ') || '(none)';
    console.log(
      `  ${d.name.slice(0, width).padEnd(width)}  ${tags}${d.archived ? '  [archived]' : ''}`,
    );
  }
  const none = list.filter((d) => d.tags.length === 0).length;
  const noneNote = none > 0 ? ` (${none} with no tag to give)` : '';
  if (!write) {
    console.log(
      `\n${list.length} dishes${noneNote}. Nothing was changed. To give them these tags:\n` +
        '  pnpm db:assign-tags --write',
    );
  } else {
    // A snapshot before the first change (design section 9, Backups).
    const snapshot = takeSnapshot(db.$client, config, 'before-assign-tags');
    if (snapshot) console.log(`\n(saved the data first as snapshot ${snapshot.name})`);
    const now = new Date().toISOString();
    const done = list.filter((d) => assignIfUnassigned(db, d.id, now)).length;
    console.log(`\nGave ${done} of ${list.length} dishes their tags${noneNote}.`);
    if (done < list.length) {
      console.log(`${list.length - done} were saved in the app meanwhile and left alone.`);
    }
  }
}
db.$client.close();
