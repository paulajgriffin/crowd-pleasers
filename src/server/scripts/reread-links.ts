/**
 * pnpm db:reread-links                    list the dishes whose page would be read; reads nothing
 * pnpm db:reread-links --write            read them and fill in their details
 * pnpm db:reread-links --write --limit 5  only the first five
 * pnpm db:reread-links --site nytimes.com only links to one site
 * pnpm db:reread-links --retry            also those that failed before, or that robots.txt kept out
 *
 * For dishes saved before a page's other properties were kept (design section
 * 5, Dish details, Reading old links again). Slow on purpose: see
 * ../reread-links.ts. The app can stay running.
 */
import { takeSnapshot } from '../backup';
import { loadConfig } from '../config';
import { openDb } from '../db/client';
import { dish } from '../db/schema';
import { readLinkPreview } from '../link-preview';
import {
  applyPage,
  candidates,
  estimateMs,
  readState,
  rereadLinks,
  writeState,
  type Candidate,
} from '../reread-links';

const args = process.argv.slice(2);
const valueOf = (flag: string) => {
  const at = args.indexOf(flag);
  return at >= 0 ? args[at + 1] : undefined;
};
const write = args.includes('--write');
const limit = valueOf('--limit') !== undefined ? Number(valueOf('--limit')) : undefined;
if (limit !== undefined && !(Number.isInteger(limit) && limit > 0)) {
  console.error('--limit takes a whole number, for example --limit 5.');
  process.exit(1);
}

const config = loadConfig();
const db = openDb(config.dbPath);
const state = readState(config.dataDir);
const list = candidates(db.select().from(dish).all(), state, {
  retry: args.includes('--retry'),
  site: valueOf('--site'),
  limit,
});

const minutes = (ms: number) => `about ${Math.max(1, Math.round(ms / 60_000))} min`;
const bySite = new Map<string, Candidate[]>();
for (const c of list) bySite.set(c.site, [...(bySite.get(c.site) ?? []), c]);

if (list.length === 0) {
  console.log('No dish has a page left to read.');
} else if (!write) {
  console.log(`${list.length} dishes on ${bySite.size} sites have a page to read again:\n`);
  for (const [site, dishes] of bySite) {
    console.log(`  ${site} (${dishes.length})`);
    for (const c of dishes) console.log(`    ${c.name}`);
  }
  console.log(
    `\nNothing was read or changed. Reading them takes ${minutes(estimateMs(list))}:\n` +
      '  pnpm db:reread-links --write',
  );
} else {
  console.log(
    `Reading ${list.length} pages on ${bySite.size} sites, one at a time (${minutes(estimateMs(list))}).\n`,
  );
  let snapshotTaken = false;
  const summary = await rereadLinks(list, {
    readPage: (url) => readLinkPreview(url),
    apply: (c, page) => {
      // A snapshot before the first change (design section 9, Backups).
      if (!snapshotTaken) {
        const snapshot = takeSnapshot(db.$client, config, 'before-reread');
        if (snapshot) console.log(`  (saved the data first as snapshot ${snapshot.name})`);
        snapshotTaken = true;
      }
      return applyPage(db, c, page, new Date().toISOString());
    },
    record: (c, outcome) => {
      state[c.id] = { url: c.url, at: new Date().toISOString(), outcome };
      writeState(config.dataDir, state);
    },
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
    now: Date.now,
    log: console.log,
  });
  const n = summary.counts;
  console.log(
    `\nFilled in ${n.filled}. Nothing to give: ${n.nothing}. Kept out by robots.txt: ${n.robots}. ` +
      `Could not be read: ${n.failed}. Changed meanwhile: ${n.gone}.`,
  );
  for (const [site, why] of summary.stopped) console.log(`Left ${site} alone after it ${why}.`);
  const later = summary.left.length + n['turned-away'];
  if (later > 0) {
    console.log(`${later} are left for another run, another day: pnpm db:reread-links --write`);
  }
}
db.$client.close();
