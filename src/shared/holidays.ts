/**
 * US holidays shown on the Plan (design 6.1): the federal holidays plus the
 * days that usually change what's for dinner. Each is marked on its actual
 * date (not the weekday a federal holiday is observed on when it falls on a
 * weekend). Computed, so it works for any year with no data to maintain.
 *
 * Food days (design 6.1, **Food days**) are a fixed list shown alongside the
 * holidays unless a device turns them off on the Household page. A device can
 * turn the holidays off there too (design 6.7).
 */
import { addDays } from './dates';
import type { IsoDate } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number): IsoDate => `${y}-${pad(m)}-${pad(d)}`;

/** Day of the week (0 = Sunday) for a date. */
function weekday(y: number, m: number, d: number): number {
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** The nth `dow` (0 = Sunday) of a month; n = -1 for the last one. */
function nthWeekday(y: number, m: number, dow: number, n: number): number {
  if (n > 0) {
    const first = weekday(y, m, 1);
    return 1 + ((dow - first + 7) % 7) + (n - 1) * 7;
  }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return last - ((weekday(y, m, last) - dow + 7) % 7);
}

/** Western (Gregorian) Easter Sunday: the anonymous Gregorian algorithm. */
export function easter(y: number): IsoDate {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(y, month, day);
}

const SUN = 0;
const MON = 1;
const THU = 4;
const FRI = 5;

/** Every marked holiday in a year, by date. */
export function holidaysInYear(y: number): Map<IsoDate, string> {
  const list: [IsoDate, string][] = [
    [iso(y, 1, 1), "New Year's Day"],
    [iso(y, 1, nthWeekday(y, 1, MON, 3)), 'MLK Day'],
    [iso(y, 2, 14), "Valentine's Day"],
    [iso(y, 2, nthWeekday(y, 2, MON, 3)), "Presidents' Day"],
    [easter(y), 'Easter'],
    [iso(y, 5, nthWeekday(y, 5, SUN, 2)), "Mother's Day"],
    [iso(y, 5, nthWeekday(y, 5, MON, -1)), 'Memorial Day'],
    [iso(y, 6, nthWeekday(y, 6, SUN, 3)), "Father's Day"],
    [iso(y, 6, 19), 'Juneteenth'],
    [iso(y, 7, 4), 'Independence Day'],
    [iso(y, 9, nthWeekday(y, 9, MON, 1)), 'Labor Day'],
    [iso(y, 10, nthWeekday(y, 10, MON, 2)), 'Columbus Day'],
    [iso(y, 10, 31), 'Halloween'],
    [iso(y, 11, 11), 'Veterans Day'],
    [iso(y, 11, nthWeekday(y, 11, THU, 4)), 'Thanksgiving'],
    [iso(y, 12, 24), 'Christmas Eve'],
    [iso(y, 12, 25), 'Christmas'],
    [iso(y, 12, 31), "New Year's Eve"],
  ];
  // No two fall on the same date (Valentine's is fixed, Presidents' Day a
  // Monday from the 15th to the 21st), so a map loses nothing.
  return new Map(list);
}

const cache = new Map<number, Map<IsoDate, string>>();

/** The holiday on a date, or null. */
export function holidayOn(date: IsoDate): string | null {
  const year = Number(date.slice(0, 4));
  let byDate = cache.get(year);
  if (!byDate) {
    byDate = holidaysInYear(year);
    cache.set(year, byDate);
  }
  return byDate.get(date) ?? null;
}

/** A food day: its name (without "National") and its emoji. */
export interface FoodDay {
  name: string;
  emoji: string;
}

/** Every food day in a year, by date. A date can have more than one. */
export function foodDaysInYear(y: number): Map<IsoDate, FoodDay[]> {
  const list: [IsoDate, string, string][] = [
    [iso(y, 1, 4), '🍝', 'Spaghetti Day'],
    [iso(y, 1, 6), '🫘', 'Bean Day'],
    [iso(y, 1, 20), '🧀', "Cheese Lover's Day"],
    [iso(y, 1, 23), '🥧', 'Pie Day'],
    [iso(y, 1, 25), '🥃', 'Burns Night'],
    [iso(y, 2, 9), '🍕', 'Pizza Day'],
    [addDays(easter(y), -47), '🥞', 'Pancake Day'],
    [iso(y, 2, 22), '🍹', 'Margarita Day'],
    [iso(y, 2, nthWeekday(y, 2, THU, 4)), '🌶️', 'Chili Day'],
    [iso(y, 3, 14), '🥧', 'Pi Day'],
    [iso(y, 3, 17), '☘️', "St. Patrick's Day"],
    [iso(y, 4, 2), '🥜', 'PB&J Day'],
    [iso(y, 4, 7), '🍺', 'Beer Day'],
    [iso(y, 4, 12), '🥪', 'Grilled Cheese Day'],
    [iso(y, 5, 5), '🪅', 'Cinco de Mayo'],
    [iso(y, 5, 28), '🍔', 'Hamburger Day'],
    [iso(y, 6, nthWeekday(y, 6, FRI, 1)), '🍩', 'Donut Day'],
    [iso(y, 6, 4), '🧀', 'Cheese Day'],
    [iso(y, 6, 18), '🍣', 'Sushi Day'],
    [iso(y, 7, 6), '🍗', 'Fried Chicken Day'],
    [iso(y, 7, 13), '🍟', 'French Fry Day'],
    [iso(y, 7, 14), '🥖', 'Bastille Day'],
    [iso(y, 7, nthWeekday(y, 7, SUN, 3)), '🍦', 'Ice Cream Day'],
    [iso(y, 8, nthWeekday(y, 8, FRI, 1)), '🍻', 'International Beer Day'],
    [iso(y, 8, 4), '🍪', 'Chocolate Chip Cookie Day'],
    [iso(y, 9, 18), '🍔', 'Cheeseburger Day'],
    [iso(y, 9, 29), '☕', 'Coffee Day'],
    [iso(y, 10, 1), '🥦', 'World Vegetarian Day'],
    [iso(y, 10, 4), '🌮', 'Taco Day'],
    [iso(y, 10, 16), '🌍', 'World Food Day'],
    [iso(y, 10, 17), '🍝', 'Pasta Day'],
    [iso(y, 10, 25), '🍝', 'World Pasta Day'],
    [iso(y, 11, 3), '🥪', 'Sandwich Day'],
    [iso(y, 11, 17), '🍞', 'Homemade Bread Day'],
    [iso(y, 12, 4), '🍪', 'Cookie Day'],
    [iso(y, 12, 8), '🍫', 'Brownie Day'],
    [iso(y, 12, 14), '🍲', 'Bouillabaisse Day'],
  ];
  const byDate = new Map<IsoDate, FoodDay[]>();
  for (const [date, emoji, name] of list) {
    byDate.set(date, [...(byDate.get(date) ?? []), { name, emoji }]);
  }
  return byDate;
}

const foodCache = new Map<number, Map<IsoDate, FoodDay[]>>();

/** The food days on a date, in list order; empty when there are none. */
export function foodDaysOn(date: IsoDate): FoodDay[] {
  const year = Number(date.slice(0, 4));
  let byDate = foodCache.get(year);
  if (!byDate) {
    byDate = foodDaysInYear(year);
    foodCache.set(year, byDate);
  }
  return byDate.get(date) ?? [];
}

/** One thing a day is named for: a holiday (no emoji) or a food day. */
export interface DayMark {
  name: string;
  emoji?: string;
}

/** What a day is named for: its holiday first, then its food days, each if shown. */
export function dayMarks(
  date: IsoDate,
  { holidays, foodDays }: { holidays: boolean; foodDays: boolean },
): DayMark[] {
  const holiday = holidays ? holidayOn(date) : null;
  return [...(holiday ? [{ name: holiday }] : []), ...(foodDays ? foodDaysOn(date) : [])];
}

/** Marks as plain text for labels: "Valentine's Day · Pancake Day" (no emoji). */
export function dayMarksText(marks: DayMark[]): string {
  return marks.map((m) => m.name).join(' · ');
}
