import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  describeData,
  holdServerLock,
  KEEP_SNAPSHOTS,
  listSnapshots,
  resetData,
  restoreSnapshot,
  takeDailySnapshot,
  takeSnapshot,
  type DataPaths,
} from '../../src/server/backup';
import { openDb } from '../../src/server/db/client';
import { person } from '../../src/server/db/schema';
import { ensureHousehold } from '../../src/server/household';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

const HOUR = 60 * 60 * 1000;
const at = (hours: number) => new Date(Date.parse('2026-11-10T20:00:00Z') + hours * HOUR);

function pathsOf(server: TestServer): DataPaths {
  return {
    dataDir: server.dataDir,
    dbPath: join(server.dataDir, 'app.db'),
    photosDir: server.photos.dir,
    backupDir: join(server.dataDir, 'backups'),
  };
}

/** Counts and fingerprint of whatever is at a data directory's paths now. */
function describeAt(dbPath: string, photosDir: string) {
  const db = openDb(dbPath);
  try {
    return describeData(db.$client, photosDir);
  } finally {
    db.$client.close();
  }
}

describe('snapshots (design section 9, Backups)', () => {
  it('is a working data directory with the same rows and photo files', async () => {
    t = await createTestServer({ seed: true });
    const c = t.make.cook();
    const ph = await t.make.photo({ cookId: c.id });
    const paths = pathsOf(t);

    const s = takeSnapshot(t.db.$client, paths, 'daily', at(0))!;
    expect(s.reason).toBe('daily');
    expect(s.takenAt).toBe(at(0).toISOString());
    expect(s.counts.people).toBeGreaterThan(0);
    expect(existsSync(join(s.dir, 'photos', `${ph.id}.jpg`))).toBe(true);

    const live = describeData(t.db.$client, paths.photosDir);
    const copy = describeAt(join(s.dir, 'app.db'), join(s.dir, 'photos'));
    expect(copy).toEqual(live);
    expect(s.fingerprint).toBe(live.fingerprint);
  });

  it('skips an empty database', async () => {
    t = await createTestServer();
    const paths = pathsOf(t);
    expect(takeSnapshot(t.db.$client, paths, 'before-reset')).toBeNull();
    expect(existsSync(paths.backupDir)).toBe(false);
  });

  it(`keeps only the ${KEEP_SNAPSHOTS} newest, of every kind together`, async () => {
    t = await createTestServer({ seed: true });
    const paths = pathsOf(t);
    const reasons = ['daily', 'before-reset', 'daily', 'before-restore', 'daily'] as const;
    const names = reasons.map((r, i) => takeSnapshot(t.db.$client, paths, r, at(i))!.name);
    expect(listSnapshots(paths.backupDir).map((s) => s.name)).toEqual(names.slice(2).reverse());
    expect(readdirSync(paths.backupDir)).toHaveLength(KEEP_SNAPSHOTS);
  });

  it('daily: only when the newest is a day old and the data changed', async () => {
    t = await createTestServer({ seed: true });
    const paths = pathsOf(t);
    expect(takeDailySnapshot(t.db.$client, paths, at(0))).not.toBeNull();
    expect(takeDailySnapshot(t.db.$client, paths, at(1))).toBeNull(); // too soon
    expect(takeDailySnapshot(t.db.$client, paths, at(25))).toBeNull(); // unchanged
    t.make.person({ name: 'Kayla' });
    expect(takeDailySnapshot(t.db.$client, paths, at(23))).toBeNull(); // changed, too soon
    expect(takeDailySnapshot(t.db.$client, paths, at(26))?.reason).toBe('daily');
    expect(listSnapshots(paths.backupDir)).toHaveLength(2);
  });
});

describe('reset and restore', () => {
  it('a reset can be undone with the snapshot it leaves', async () => {
    t = await createTestServer({ seed: true });
    const c = t.make.cook();
    await t.make.photo({ cookId: c.id });
    const paths = pathsOf(t);
    const original = describeData(t.db.$client, paths.photosDir);

    const { snapshot } = resetData(paths, at(0));
    expect(snapshot?.reason).toBe('before-reset');
    expect(existsSync(paths.dbPath)).toBe(false);
    expect(existsSync(paths.photosDir)).toBe(false);

    // Someone starts over with new data before noticing.
    const fresh = openDb(paths.dbPath);
    const home = ensureHousehold(fresh, t.household);
    fresh
      .insert(person)
      .values({
        id: 'p-new',
        householdId: home.id,
        name: 'X',
        notes: '',
        createdAt: '2026-11-10T00:00:00Z',
      })
      .run();
    fresh.$client.close();

    const { restored, before } = restoreSnapshot(paths, snapshot!.name, at(1));
    expect(restored.name).toBe(snapshot!.name);
    expect(before?.reason).toBe('before-restore');
    expect(describeAt(paths.dbPath, paths.photosDir)).toEqual(original);
  });

  it('restores the oldest kept snapshot even though the restore prunes it', async () => {
    t = await createTestServer({ seed: true });
    const paths = pathsOf(t);
    const oldest = takeSnapshot(t.db.$client, paths, 'daily', at(0))!;
    const wanted = describeData(t.db.$client, paths.photosDir);
    t.make.person({ name: 'Second' });
    takeSnapshot(t.db.$client, paths, 'daily', at(1));
    t.make.person({ name: 'Third' });
    takeSnapshot(t.db.$client, paths, 'daily', at(2));

    restoreSnapshot(paths, oldest.name, at(3));
    expect(describeAt(paths.dbPath, paths.photosDir)).toEqual(wanted);
    expect(listSnapshots(paths.backupDir).map((s) => s.name)).not.toContain(oldest.name);
  });

  it('refuses while a server is running on the data directory', async () => {
    t = await createTestServer({ seed: true });
    const paths = pathsOf(t);
    const s = takeSnapshot(t.db.$client, paths, 'daily', at(0))!;
    const release = holdServerLock(paths.dataDir);
    try {
      expect(() => restoreSnapshot(paths, s.name)).toThrow(/Stop it first/);
    } finally {
      release();
    }
    expect(() => restoreSnapshot(paths, s.name, at(1))).not.toThrow();
  });

  it('refuses an unknown snapshot name and changes nothing', async () => {
    t = await createTestServer({ seed: true });
    const paths = pathsOf(t);
    const before = describeData(t.db.$client, paths.photosDir);
    expect(() => restoreSnapshot(paths, 'nope')).toThrow(/No snapshot named/);
    expect(describeData(t.db.$client, paths.photosDir)).toEqual(before);
    expect(listSnapshots(paths.backupDir)).toHaveLength(0);
  });
});
