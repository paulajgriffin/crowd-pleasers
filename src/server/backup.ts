/**
 * Snapshots of the data directory (design section 9, "Backups").
 *
 * A snapshot is a folder in BACKUP_DIR shaped like a data directory, so it can
 * be used as DATA_DIR directly:
 *   <name>/app.db         consistent copy of the database (VACUUM INTO)
 *   <name>/photos/        copy of the photo files
 *   <name>/snapshot.json  when, why, row counts and a fingerprint of the data
 *
 * Taken before `db:seed --reset`, before a restore, and daily when the data
 * changed. Only the KEEP_SNAPSHOTS newest are kept, of every kind together.
 */
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';

export const KEEP_SNAPSHOTS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
const SNAPSHOT_FILE = 'snapshot.json';
const LOCK_FILE = 'server.pid';

export type SnapshotReason =
  'before-reset' | 'before-restore' | 'before-reread' | 'before-assign-tags' | 'daily';

export interface DataCounts {
  people: number;
  dishes: number;
  meals: number;
  ratings: number;
  photos: number;
}

export interface Snapshot {
  name: string;
  dir: string;
  takenAt: string;
  reason: SnapshotReason;
  counts: DataCounts;
  fingerprint: string;
}

/** Where a data directory's database, photos and snapshots live. */
export interface DataPaths {
  dataDir: string;
  dbPath: string;
  photosDir: string;
  backupDir: string;
}

const isEmpty = (c: DataCounts) => c.people === 0 && c.dishes === 0;

/** Row counts and a hash of every row and photo file name. */
export function describeData(
  sqlite: Database.Database,
  photosDir: string,
): { counts: DataCounts; fingerprint: string } {
  const hash = createHash('sha256');
  const tables = sqlite
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
    )
    .pluck()
    .all() as string[];
  const sizes: Record<string, number> = {};
  for (const table of tables) {
    const rows = sqlite
      .prepare(`SELECT * FROM "${table.replaceAll('"', '""')}"`)
      .all()
      .map((r) => JSON.stringify(r))
      .sort();
    sizes[table] = rows.length;
    hash.update(`${table}\n${rows.join('\n')}\n`);
  }
  const files = existsSync(photosDir) ? readdirSync(photosDir).sort() : [];
  hash.update(`photos\n${files.join('\n')}\n`);
  return {
    counts: {
      people: sizes.person ?? 0,
      dishes: sizes.dish ?? 0,
      meals: sizes.cook ?? 0,
      ratings: sizes.feedback ?? 0,
      photos: sizes.photo ?? 0,
    },
    fingerprint: hash.digest('hex'),
  };
}

/** "3 people, 18 dishes, 29 meals, 40 ratings, 20 photos" */
export function formatCounts(c: DataCounts): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return [
    n(c.people, 'person', 'people'),
    n(c.dishes, 'dish', 'dishes'),
    n(c.meals, 'meal', 'meals'),
    n(c.ratings, 'rating', 'ratings'),
    n(c.photos, 'photo', 'photos'),
  ].join(', ');
}

/** Snapshots in BACKUP_DIR, newest first. Folders without a readable snapshot.json are ignored. */
export function listSnapshots(backupDir: string): Snapshot[] {
  if (!existsSync(backupDir)) return [];
  const found: Snapshot[] = [];
  for (const name of readdirSync(backupDir)) {
    if (name.startsWith('.')) continue;
    const dir = join(backupDir, name);
    try {
      const meta = JSON.parse(readFileSync(join(dir, SNAPSHOT_FILE), 'utf8'));
      found.push({ ...meta, name, dir });
    } catch {
      // not a snapshot
    }
  }
  return found.sort((a, b) =>
    a.takenAt === b.takenAt ? b.name.localeCompare(a.name) : b.takenAt.localeCompare(a.takenAt),
  );
}

/** Delete all but the `keep` newest snapshots, and leftovers of interrupted ones. */
export function pruneSnapshots(backupDir: string, keep = KEEP_SNAPSHOTS, now = new Date()) {
  for (const old of listSnapshots(backupDir).slice(keep)) {
    rmSync(old.dir, { recursive: true, force: true });
  }
  if (!existsSync(backupDir)) return;
  for (const name of readdirSync(backupDir)) {
    if (!name.startsWith('.partial-')) continue;
    const dir = join(backupDir, name);
    if (now.getTime() - statSync(dir).mtimeMs > 60 * 60 * 1000) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

function snapshotName(backupDir: string, takenAt: Date, reason: SnapshotReason) {
  const stamp = takenAt.toISOString().slice(0, 19).replaceAll(':', '-') + 'Z';
  let name = `${stamp}_${reason}`;
  for (let i = 2; existsSync(join(backupDir, name)); i++) name = `${stamp}_${reason}-${i}`;
  return name;
}

/**
 * Copy the database and photos into a new snapshot, then prune to the newest
 * KEEP_SNAPSHOTS. Returns null (and writes nothing) when the database has no
 * people and no dishes.
 */
export function takeSnapshot(
  sqlite: Database.Database,
  paths: Pick<DataPaths, 'photosDir' | 'backupDir'>,
  reason: SnapshotReason,
  now = new Date(),
): Snapshot | null {
  if (isEmpty(describeData(sqlite, paths.photosDir).counts)) return null;

  mkdirSync(paths.backupDir, { recursive: true });
  const name = snapshotName(paths.backupDir, now, reason);
  const partial = join(paths.backupDir, `.partial-${name}`);
  rmSync(partial, { recursive: true, force: true });
  mkdirSync(partial);
  try {
    sqlite.prepare('VACUUM INTO ?').run(join(partial, 'app.db'));
    const photos = join(partial, 'photos');
    if (existsSync(paths.photosDir)) cpSync(paths.photosDir, photos, { recursive: true });
    else mkdirSync(photos);

    // Describe the copy itself, so the record matches what a restore brings back.
    const copy = new Database(join(partial, 'app.db'), { readonly: true });
    let described: ReturnType<typeof describeData>;
    try {
      described = describeData(copy, photos);
    } finally {
      copy.close();
    }
    const meta = { takenAt: now.toISOString(), reason, ...described };
    writeFileSync(join(partial, SNAPSHOT_FILE), JSON.stringify(meta, null, 2) + '\n');
    renameSync(partial, join(paths.backupDir, name));
  } catch (e) {
    rmSync(partial, { recursive: true, force: true });
    throw e;
  }
  pruneSnapshots(paths.backupDir, KEEP_SNAPSHOTS, now);
  return listSnapshots(paths.backupDir).find((s) => s.name === name) ?? null;
}

/**
 * The daily snapshot: taken only when the newest snapshot is at least 24 hours
 * old (or there is none) and the data differs from it.
 */
export function takeDailySnapshot(
  sqlite: Database.Database,
  paths: Pick<DataPaths, 'photosDir' | 'backupDir'>,
  now = new Date(),
): Snapshot | null {
  const newest = listSnapshots(paths.backupDir)[0];
  if (newest && now.getTime() - Date.parse(newest.takenAt) < DAY_MS) return null;
  if (newest && describeData(sqlite, paths.photosDir).fingerprint === newest.fingerprint) {
    return null;
  }
  return takeSnapshot(sqlite, paths, 'daily', now);
}

// ---------------------------------------------------------------------------
// Server lock: restore refuses while a server is using the data directory.

/** Record this process as the server for `dataDir`. Returns a function that removes the record. */
export function holdServerLock(dataDir: string): () => void {
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, LOCK_FILE);
  writeFileSync(file, `${process.pid}\n`);
  return () => {
    try {
      if (readFileSync(file, 'utf8').trim() === String(process.pid)) rmSync(file);
    } catch {
      // already gone
    }
  };
}

/** The process id of a live server using `dataDir`, or null. */
export function runningServer(dataDir: string): number | null {
  let pid: number;
  try {
    pid = Number(readFileSync(join(dataDir, LOCK_FILE), 'utf8').trim());
  } catch {
    return null;
  }
  if (!Number.isInteger(pid) || pid <= 0) return null;
  try {
    process.kill(pid, 0);
    return pid;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM' ? pid : null;
  }
}

function serverRunningError(dataDir: string, pid: number) {
  return new Error(
    `A server (process ${pid}) is using ${dataDir}. Stop it first. ` +
      `If no server is running, delete ${join(dataDir, LOCK_FILE)}.`,
  );
}

function removeData(paths: Pick<DataPaths, 'dbPath' | 'photosDir'>) {
  for (const f of [paths.dbPath, `${paths.dbPath}-wal`, `${paths.dbPath}-shm`]) {
    rmSync(f, { force: true });
  }
  rmSync(paths.photosDir, { recursive: true, force: true });
}

function snapshotCurrent(paths: DataPaths, reason: SnapshotReason, now: Date): Snapshot | null {
  if (!existsSync(paths.dbPath)) return null;
  const sqlite = new Database(paths.dbPath);
  try {
    return takeSnapshot(sqlite, paths, reason, now);
  } finally {
    sqlite.close();
  }
}

/**
 * For `db:seed --reset`: snapshot the current data, then delete the database
 * and photos. If the snapshot fails, nothing is deleted.
 */
export function resetData(paths: DataPaths, now = new Date()): { snapshot: Snapshot | null } {
  const snapshot = snapshotCurrent(paths, 'before-reset', now);
  removeData(paths);
  return { snapshot };
}

/**
 * Replace the data directory's database and photos with a snapshot, after
 * snapshotting the current data. Refuses while a server is running on it.
 */
export function restoreSnapshot(
  paths: DataPaths,
  name: string,
  now = new Date(),
): { restored: Snapshot; before: Snapshot | null } {
  const pid = runningServer(paths.dataDir);
  if (pid !== null) throw serverRunningError(paths.dataDir, pid);
  const restored = listSnapshots(paths.backupDir).find((s) => s.name === name);
  if (!restored) throw new Error(`No snapshot named "${name}" in ${paths.backupDir}.`);

  // Stage a copy first: snapshotting the current data may prune the chosen one.
  const staging = join(paths.dataDir, '.restore-staging');
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  try {
    cpSync(join(restored.dir, 'app.db'), join(staging, 'app.db'));
    cpSync(join(restored.dir, 'photos'), join(staging, 'photos'), { recursive: true });
    const before = snapshotCurrent(paths, 'before-restore', now);
    removeData(paths);
    renameSync(join(staging, 'app.db'), paths.dbPath);
    renameSync(join(staging, 'photos'), paths.photosDir);
    return { restored, before };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
