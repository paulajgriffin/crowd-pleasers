/**
 * Server settings, all from the environment (design section 9).
 *
 *   PORT            port to listen on (default 8787)
 *   HOST            address to listen on (default 127.0.0.1, so only the Cloudflare
 *                   Tunnel on this machine can reach it; 0.0.0.0 for phone testing)
 *   DATA_DIR        holds app.db and photos/ (default ./data). Back up this folder.
 *   BACKUP_DIR      the app's own snapshots of DATA_DIR (default <DATA_DIR>-backups)
 *   HOUSEHOLD_NAME  name for the household created on first run
 *   HOUSEHOLD_TZ    IANA time zone for that household (default: this machine's)
 *   CLIENT_DIR      built client to serve (default dist/client; only if it exists)
 *   FEEDS           `off` stops reading the recipe sources' feeds (Discover, design
 *                   section 9); for tests and development without a network
 *   APP_VERSION     the build, kept on every event of the usage log (design section 5):
 *                   the git commit it was made from, set when the image is built
 *                   (deploy/README.md); `dev` when unset
 */
import { resolve } from 'node:path';
import { SLOW_REQUEST_MS } from './timing';
import { appVersionFrom } from './usage';

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  dbPath: string;
  photosDir: string;
  backupDir: string;
  householdName: string;
  householdTz: string;
  clientDir: string;
  /** Read the recipe feeds at startup and every 6 hours. */
  feeds: boolean;
  /** The build, for the usage log. */
  appVersion: string;
  /** A request this slow, in milliseconds, gets a line in the output (timing.ts). */
  slowRequestMs: number;
}

/** `SLOW_REQUEST_MS`, when it is a number that is not negative; otherwise the usual 300. */
export function slowRequestMsFrom(value: string | undefined): number {
  const n = value === undefined || value.trim() === '' ? NaN : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : SLOW_REQUEST_MS;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const dataDir = resolve(env.DATA_DIR ?? 'data');
  return {
    port: Number(env.PORT ?? 8787),
    host: env.HOST ?? '127.0.0.1',
    dataDir,
    dbPath: resolve(dataDir, 'app.db'),
    photosDir: resolve(dataDir, 'photos'),
    backupDir: resolve(env.BACKUP_DIR ?? `${dataDir}-backups`),
    householdName: env.HOUSEHOLD_NAME ?? 'Our household',
    householdTz: env.HOUSEHOLD_TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    clientDir: resolve(env.CLIENT_DIR ?? 'dist/client'),
    feeds: env.FEEDS !== 'off',
    appVersion: appVersionFrom(env.APP_VERSION),
    slowRequestMs: slowRequestMsFrom(env.SLOW_REQUEST_MS),
  };
}
