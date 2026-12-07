/**
 * The calendar feed (design section 5, Calendar feed): the plan as iCalendar
 * (RFC 5545), one all-day event per day with a dish or a day note. Pure, so the
 * server builds it from the shared views and tests can read it.
 */
import { addDays } from './dates';
import type { IsoDate, PlanDay } from './types';

/** Where the feed is served for a token. */
export function calendarFeedPath(token: string): string {
  return `/calendar/${token}.ics`;
}

/** The token in a feed path's last segment (`<token>.ics`), or null. */
export function calendarTokenFromFile(file: string): string | null {
  const match = /^([A-Za-z0-9_-]+)\.ics$/.exec(file);
  return match ? match[1]! : null;
}

export interface CalendarOptions {
  /** Days in date order; days with no dish and no note are left out. */
  days: PlanDay[];
  /** Makes each event's id unique to the household. */
  householdId: string;
  /** The app's address, e.g. `https://meals.example.com`, for links to dish pages. */
  origin: string;
  /** Whether a dish has a stored recipe: the day's first such dish is the event's location. */
  hasRecipe: (dishId: string) => boolean;
  /** When the feed is built (DTSTAMP). */
  now: Date;
}

export const CALENDAR_NAME = 'Crowd Pleasers';

/** The day's event title: the note first, then the dishes in the day's order. */
export function calendarTitle(day: PlanDay): string {
  const dishes = day.cooks.map((c) => c.dish.name).join(', ');
  return [day.note, dishes].filter((part) => part).join(' · ');
}

export function buildCalendar({
  days,
  householdId,
  origin,
  hasRecipe,
  now,
}: CalendarOptions): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Crowd Pleasers//Calendar feed//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(CALENDAR_NAME)}`,
    // Hints only: each calendar app decides how often it reads the feed.
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ];
  const stamp = icsTimestamp(now);
  for (const day of days) {
    if (day.cooks.length === 0 && !day.note) continue;
    const description = [
      ...(day.note ? [day.note] : []),
      ...day.cooks.map((c) => `${c.dish.name}\n${origin}/dishes/${encodeURIComponent(c.dish.id)}`),
    ].join('\n\n');
    // A recipe one tap from the event: the day's first dish that has one, at that
    // day's cook, where it is cooked from (design 6.5). No recipe, no location.
    const toCook = day.cooks.find((c) => hasRecipe(c.dish.id));
    lines.push(
      'BEGIN:VEVENT',
      // One id per day, so edits and moves change events in place.
      `UID:${day.date}-${householdId}@crowd-pleasers`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(day.date)}`,
      `DTEND;VALUE=DATE:${icsDate(addDays(day.date, 1))}`,
      `SUMMARY:${escapeText(calendarTitle(day))}`,
      `DESCRIPTION:${escapeText(description)}`,
      ...(toCook
        ? [
            `LOCATION:${escapeText(
              `${origin}/dishes/${encodeURIComponent(toCook.dish.id)}?cook=${encodeURIComponent(toCook.id)}`,
            )}`,
          ]
        : []),
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

const icsDate = (date: IsoDate) => date.replaceAll('-', '');

const icsTimestamp = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/** TEXT values: backslash, semicolon, comma and newline are escaped (RFC 5545 3.3.11). */
export function escapeText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

const encoder = new TextEncoder();

/**
 * Lines longer than 75 octets are folded: a CRLF and a space before the rest
 * (RFC 5545 3.1). Never inside a character, so UTF-8 stays whole.
 */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let part = '';
  let size = 0;
  // Continuation lines start with a space, which counts toward their 75.
  let limit = 75;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    if (size + n > limit) {
      parts.push(part);
      part = '';
      size = 0;
      limit = 74;
    }
    part += ch;
    size += n;
  }
  parts.push(part);
  return parts.join('\r\n ');
}
