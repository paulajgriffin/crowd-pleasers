/**
 * pnpm db:restore          list snapshots of DATA_DIR, newest first
 * pnpm db:restore <name>   snapshot the current data, then replace it with <name>
 *
 * The server must be stopped first. See backup.ts and design section 9, "Backups".
 */
import { formatCounts, listSnapshots, restoreSnapshot } from '../backup';
import { loadConfig } from '../config';

const config = loadConfig();
const name = process.argv[2];

if (!name) {
  const snapshots = listSnapshots(config.backupDir);
  if (snapshots.length === 0) {
    console.log(`No snapshots in ${config.backupDir}.`);
  } else {
    console.log(`Snapshots in ${config.backupDir}, newest first:\n`);
    for (const s of snapshots) {
      const when = new Date(s.takenAt).toLocaleString();
      console.log(`  ${s.name}\n    ${when}, ${s.reason}: ${formatCounts(s.counts)}\n`);
    }
    console.log('Restore one with: pnpm db:restore <name>');
  }
} else {
  try {
    const { restored, before } = restoreSnapshot(config, name);
    if (before) console.log(`Saved the current data as snapshot ${before.name}.`);
    console.log(
      `Restored ${restored.name} (${formatCounts(restored.counts)}) to ${config.dataDir}.`,
    );
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
