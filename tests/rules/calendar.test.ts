/** The calendar feed's iCalendar text (shared/calendar.ts, design section 5). */
import { describe, expect, it } from 'vitest';
import {
  buildCalendar,
  calendarTitle,
  calendarTokenFromFile,
  escapeText,
  foldLine,
} from '../../src/shared/calendar';
import type { PlanDay } from '../../src/shared/types';

const card = (id: string, name: string, date = '2026-11-30') => ({
  id: `c-${id}`,
  date,
  dish: { id, name, cover: null, siteIcon: null, needsDetails: false },
  stats: {
    average: null,
    ratingCount: 0,
    commentCount: 0,
    photoCount: 0,
    madeBy: [],
    hasActivity: false,
  },
});

describe('calendarTitle', () => {
  it('puts the note first, then the dishes in order', () => {
    const day: PlanDay = { date: '2026-11-30', note: 'Leftovers', cooks: [card('a', 'Soup')] };
    expect(calendarTitle(day)).toBe('Leftovers · Soup');
    expect(calendarTitle({ ...day, note: null, cooks: [card('a', 'A'), card('b', 'B')] })).toBe(
      'A, B',
    );
    expect(calendarTitle({ ...day, cooks: [] })).toBe('Leftovers');
  });
});

describe('escapeText', () => {
  it('escapes backslash, semicolon, comma and newlines', () => {
    expect(escapeText('a\\b;c,d\ne\r\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf');
  });
});

describe('foldLine', () => {
  const octets = (s: string) => new TextEncoder().encode(s).length;

  it('leaves short lines alone and folds long ones at 75 octets', () => {
    expect(foldLine('SUMMARY:Soup')).toBe('SUMMARY:Soup');
    const long = 'DESCRIPTION:' + 'x'.repeat(200);
    const folded = foldLine(long).split('\r\n');
    expect(folded.every((l) => octets(l) <= 75)).toBe(true);
    expect(folded.slice(1).every((l) => l.startsWith(' '))).toBe(true);
    expect(folded.map((l, i) => (i ? l.slice(1) : l)).join('')).toBe(long);
  });

  it('never splits a character', () => {
    const long = 'SUMMARY:' + 'Crème brûlée 🍮 '.repeat(12);
    const folded = foldLine(long).split('\r\n');
    expect(folded.every((l) => octets(l) <= 75)).toBe(true);
    expect(folded.map((l, i) => (i ? l.slice(1) : l)).join('')).toBe(long);
  });
});

describe('calendarTokenFromFile', () => {
  it('reads only <token>.ics', () => {
    expect(calendarTokenFromFile('abc_-1.ics')).toBe('abc_-1');
    expect(calendarTokenFromFile('abc')).toBeNull();
    expect(calendarTokenFromFile('a b.ics')).toBeNull();
    expect(calendarTokenFromFile('.ics')).toBeNull();
  });
});

describe('buildCalendar', () => {
  it('skips empty days and ends every line with CRLF', () => {
    const ics = buildCalendar({
      days: [
        { date: '2026-11-29', note: null, cooks: [] },
        { date: '2026-11-30', note: null, cooks: [card('a', 'Soup')] },
      ],
      householdId: 'h1',
      origin: 'https://meals.example.com',
      hasRecipe: () => false,
      now: new Date('2026-11-30T12:34:56.789Z'),
    });
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain('\r\nDTSTAMP:20261130T123456Z\r\n');
    expect(ics).toContain('\r\nUID:2026-11-30-h1@crowd-pleasers\r\n');
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    // None of its dishes has a recipe: nothing to cook from, so no location.
    expect(ics).not.toContain('LOCATION');
  });

  it("links a day to its first dish with a recipe, at that day's cook", () => {
    const ics = buildCalendar({
      days: [
        {
          date: '2026-11-30',
          note: null,
          cooks: [card('salad', 'Salad'), card('soup', 'Soup'), card('pie', 'Pie')],
        },
      ],
      householdId: 'h1',
      origin: 'https://meals.example.com',
      // The salad is first on the day but has no recipe; the soup and the pie have.
      hasRecipe: (dishId) => dishId !== 'salad',
      now: new Date('2026-11-30T12:34:56.789Z'),
    });
    expect(ics.replace(/\r\n /g, '')).toContain(
      '\r\nLOCATION:https://meals.example.com/dishes/soup?cook=c-soup\r\n',
    );
  });
});
