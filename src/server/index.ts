/** Server entry: `pnpm dev:server` (watch) or `pnpm start` (production). */
import { randomUUID } from 'node:crypto';
import { serve } from '@hono/node-server';
import { createApp } from './app';
import { formatCounts, holdServerLock, takeDailySnapshot } from './backup';
import { loadConfig } from './config';
import { openDb } from './db/client';
import { startFeedRuns } from './feeds';
import { ensureHousehold } from './household';
import { createPhotoStore } from './photos';
import { backfillSiteIcons } from './site-icons';
import { watchForHoldUps } from './timing';
import { useCannedFetch } from './testing';

const config = loadConfig();
const production = process.env.NODE_ENV === 'production';
const testing = process.env.E2E === '1';
if (testing && production) {
  console.error('E2E=1 enables test-only routes and cannot be used in production.');
  process.exit(1);
}
if (testing) useCannedFetch();
const db = openDb(config.dbPath);
const releaseLock = holdServerLock(config.dataDir);
const household = ensureHousehold(db, {
  name: config.householdName,
  timezone: config.householdTz,
});
const photos = createPhotoStore(config.photosDir);
const app = createApp({
  db,
  photos,
  clientDir: production ? config.clientDir : null,
  testing,
  appVersion: config.appVersion,
  timing: { slowMs: config.slowRequestMs },
});

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  console.log(
    `Crowd Pleasers server on http://${config.host}:${info.port} ` +
      `(household "${household.name}", ${household.timezone}; data in ${config.dataDir})`,
  );
});

// Site icons (design section 5): look up any linked site with no row yet, in
// the background, so dishes saved before site icons (or offline) get theirs.
backfillSiteIcons({
  db,
  photos,
  householdId: household.id,
  now: () => new Date().toISOString(),
  newId: () => randomUUID(),
})
  .then((n) => n > 0 && console.log(`Looked up the icons of ${n} sites.`))
  .catch((e) => console.error('Site icon lookup failed:', e));

// Recipe feeds (design section 9, Discover): now and every 6 hours. Off in
// end-to-end runs, which use the seeded new recipes, and with FEEDS=off.
const stopFeeds =
  config.feeds && !testing
    ? startFeedRuns({
        db,
        photos,
        householdId: household.id,
        now: () => new Date().toISOString(),
        newId: () => randomUUID(),
        log: (msg) => console.log(msg),
      })
    : () => {};

// Daily snapshot (design section 9, "Backups"): checked now and every hour;
// taken only when the newest snapshot is a day old and the data has changed.
function dailySnapshot() {
  try {
    const s = takeDailySnapshot(db.$client, config);
    if (s) console.log(`Snapshot ${s.name} (${formatCounts(s.counts)}) in ${config.backupDir}`);
  } catch (e) {
    console.error('Daily snapshot failed:', e);
  }
}
dailySnapshot();
const snapshotTimer = setInterval(dailySnapshot, 60 * 60 * 1000);

// Request timing (design section 9): say so when the server was held up.
const stopWatchingHoldUps = watchForHoldUps();

function shutdown() {
  clearInterval(snapshotTimer);
  stopWatchingHoldUps();
  stopFeeds();
  server.close();
  db.$client.close();
  releaseLock();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
