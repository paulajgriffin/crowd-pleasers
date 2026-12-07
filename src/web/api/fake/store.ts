/**
 * In-memory rows for the fake Api, seeded from the shared fixtures. Lives for
 * the page's lifetime; reloading the page starts again from the fixtures.
 */
import { todayIn } from '../../../shared/dates';
import { buildFixtures, fixtureSiteIconUrls } from '../../../shared/fixtures';
import type { RuleCheck } from '../../../shared/rules';
import type { Photo, PhotoRow } from '../../../shared/types';
import { createViews, type Rows } from '../../../shared/views';
import { ApiError } from '../errors';

export interface FakeStore {
  rows: Rows;
  today(): string;
  views(): ReturnType<typeof createViews>;
  /** Object URLs for photos uploaded in this session, by photo id. */
  blobUrls: Map<string, string>;
  newId(prefix: string): string;
  now(): string;
}

export function createFakeStore(timezone?: string): FakeStore {
  const tz = timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const rows = buildFixtures(todayIn(tz), { timezone: tz });
  const blobUrls = new Map<string, string>();
  let seq = 0;

  const photoUrls = (p: PhotoRow): Photo => {
    const url = blobUrls.get(p.id) ?? p.sourceUrl ?? '';
    return { id: p.id, url, thumbUrl: url };
  };

  return {
    rows,
    blobUrls,
    today: () => todayIn(rows.household.timezone),
    // The fake has no server to fetch icons: only the fixture sites have them.
    views: () => createViews(rows, photoUrls, (s) => fixtureSiteIconUrls[s.host] ?? ''),
    newId: (prefix) => `${prefix}-new-${++seq}`,
    now: () => new Date().toISOString(),
  };
}

export function notFound(what: string): never {
  throw new ApiError('not_found', `That ${what} no longer exists.`);
}

export function enforce(check: RuleCheck): void {
  if (!check.ok) throw new ApiError(check.code, check.message);
}

let delayMs = 120;

/** Base artificial latency; tests set 0. */
export function setFakeDelay(ms: number): void {
  delayMs = ms;
}

/** Simulate a network round trip and hand back a copy the caller cannot mutate. */
export async function respond<T>(value: T): Promise<T> {
  if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs + Math.random() * delayMs));
  return value === undefined ? value : structuredClone(value);
}
