/**
 * The household. The MVP has exactly one; it is created on first run from
 * HOUSEHOLD_NAME and HOUSEHOLD_TZ (design section 9, "First run"). People are
 * added in the app.
 */
import { randomUUID } from 'node:crypto';
import type { HouseholdRow, IsoDate } from '../shared/types';
import { todayIn } from '../shared/dates';
import type { Db } from './db/client';
import { household } from './db/schema';

export function ensureHousehold(
  db: Db,
  defaults: { name: string; timezone: string },
): HouseholdRow {
  const existing = db.select().from(household).limit(1).get();
  if (existing) return existing;
  const row: HouseholdRow = { id: randomUUID(), name: defaults.name, timezone: defaults.timezone };
  db.insert(household).values(row).run();
  return row;
}

/** "Today" in the household's time zone. Every device uses this, never its own clock. */
export function householdToday(h: HouseholdRow, now: Date = new Date()): IsoDate {
  return todayIn(h.timezone, now);
}
