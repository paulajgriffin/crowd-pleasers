/**
 * pnpm db:seed           fill an empty database with the development dataset
 * pnpm db:seed --reset   snapshot DATA_DIR (see backup.ts), then delete its
 *                        database and photos first
 *
 * Refuses to touch a database that already has people or dishes, so it can
 * never mix sample data into real data.
 */
import { formatCounts, resetData } from '../backup';
import { loadConfig } from '../config';
import { openDb } from '../db/client';
import { dish, household, person } from '../db/schema';
import { createPhotoStore } from '../photos';
import { seed } from '../seed';

const config = loadConfig();
const reset = process.argv.includes('--reset');

if (reset) {
  const { snapshot } = resetData(config);
  if (snapshot) {
    console.log(
      `Saved the old data (${formatCounts(snapshot.counts)}) as snapshot ${snapshot.name}.\n` +
        `Undo this reset with: pnpm db:restore ${snapshot.name}`,
    );
  }
  console.log(`Reset ${config.dataDir}`);
}

const db = openDb(config.dbPath);
if (db.select().from(person).limit(1).get() || db.select().from(dish).limit(1).get()) {
  console.error(
    `${config.dbPath} already has people or dishes. Use --reset to replace it with sample data.`,
  );
  process.exit(1);
}

await seed(db, createPhotoStore(config.photosDir), {
  household: db.select().from(household).limit(1).get(),
  timezone: config.householdTz,
  householdName: config.householdName,
  log: console.log,
});
db.$client.close();
