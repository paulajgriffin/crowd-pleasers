/**
 * Calendar-date helpers. Dates are `YYYY-MM-DD` strings with no time and no
 * zone; arithmetic is done in UTC so it never shifts across DST changes.
 */
import type { IsoDate } from './types';

function toUtc(date: IsoDate): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtc(d: Date): IsoDate {
  return d.toISOString().slice(0, 10);
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return fromUtc(toUtc(value)) === value;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

/** Whole days from `a` to `b` (positive when `b` is later). */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  return Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 86_400_000);
}

/** Every date from `from` to `to`, inclusive. Empty if `to` is before `from`. */
export function dateRange(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** One formatter per time zone: making one costs far more than using it. */
const dateFormats = new Map<string, Intl.DateTimeFormat>();

/** Today's date in an IANA time zone. The day changes at local midnight. */
export function todayIn(timeZone: string, now: Date = new Date()): IsoDate {
  let format = dateFormats.get(timeZone);
  if (!format) {
    // en-CA formats as YYYY-MM-DD.
    format = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    dateFormats.set(timeZone, format);
  }
  return format.format(now);
}

/**
 * How many minutes an IANA time zone is ahead of UTC at a moment: negative
 * west of UTC (-480 for Pacific standard time, -420 in its summer). Local time
 * there is the moment plus that many minutes.
 */
export function utcOffsetMinutes(timeZone: string, at: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)!.value);
  const local = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
  return Math.round((local - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
}

/** The Monday on or before a date (weeks run Monday to Sunday). */
export function mondayOnOrBefore(date: IsoDate): IsoDate {
  const dow = toUtc(date).getUTCDay(); // 0 = Sunday
  return addDays(date, -((dow + 6) % 7));
}

/** How many days "Earlier" and "Show more" each add to the Plan's span. */
export const PLAN_SPAN_STEP = 7;

/** How far the Plan's span has been extended: presses of "Earlier" and of "Show more". */
export interface PlanSpanSteps {
  earlier: number;
  later: number;
}

/**
 * The days the desktop Plan shows (design 6.1, "The days"): yesterday, today
 * and the next seven days. Each "Earlier" adds the seven days before, each
 * "Show more" the seven days after. The span starts from today, not from
 * Monday, because planning happens on any day of the week. This is the one
 * place that says so: another pattern (calendar weeks, say) would replace this
 * function and `planStepsFor`.
 */
export function planSpan(
  today: IsoDate,
  steps: PlanSpanSteps = { earlier: 0, later: 0 },
): { from: IsoDate; to: IsoDate } {
  return {
    from: addDays(today, -1 - PLAN_SPAN_STEP * steps.earlier),
    to: addDays(today, 7 + PLAN_SPAN_STEP * steps.later),
  };
}

/** The fewest presses of "Earlier" and "Show more" that bring `date` into the Plan's span. */
export function planStepsFor(today: IsoDate, date: IsoDate): PlanSpanSteps {
  const { from, to } = planSpan(today);
  return {
    earlier: Math.max(0, Math.ceil(daysBetween(date, from) / PLAN_SPAN_STEP)),
    later: Math.max(0, Math.ceil(daysBetween(to, date) / PLAN_SPAN_STEP)),
  };
}

export type DayState = 'past' | 'today' | 'future';

export function dayState(date: IsoDate, today: IsoDate): DayState {
  if (date < today) return 'past';
  if (date > today) return 'future';
  return 'today';
}

const weekdayShort = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
const weekdayLong = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' });
const monthDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const monthDayYear = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "Tue" */
export function formatWeekday(date: IsoDate): string {
  return weekdayShort.format(toUtc(date));
}

/** "Tuesday" */
export function formatWeekdayLong(date: IsoDate): string {
  return weekdayLong.format(toUtc(date));
}

/** "Nov 10" */
export function formatMonthDay(date: IsoDate): string {
  return monthDay.format(toUtc(date));
}

/** "Oct 20, 2026" */
export function formatFullDate(date: IsoDate): string {
  return monthDayYear.format(toUtc(date));
}

/** "Nov 10–16", "Nov 28 – Dec 4" */
export function formatRange(from: IsoDate, to: IsoDate): string {
  const a = toUtc(from);
  const b = toUtc(to);
  if (a.getUTCMonth() === b.getUTCMonth()) return `${formatMonthDay(from)}–${b.getUTCDate()}`;
  return `${formatMonthDay(from)} – ${formatMonthDay(to)}`;
}

/**
 * How long ago `date` was, for "last cooked" lines: "today", "yesterday",
 * "5 days ago", "3 weeks ago", "4 months ago", "2 years ago".
 */
export function formatAgo(date: IsoDate, today: IsoDate): string {
  const days = daysBetween(date, today);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 730) return `${Math.floor(days / 30)} months ago`;
  return `${Math.floor(days / 365)} years ago`;
}
