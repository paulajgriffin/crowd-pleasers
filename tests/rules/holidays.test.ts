import { describe, expect, it } from 'vitest';
import {
  dayMarks,
  dayMarksText,
  easter,
  foodDaysInYear,
  foodDaysOn,
  holidayOn,
  holidaysInYear,
} from '../../src/shared/holidays';

describe('US holidays', () => {
  it('marks the 2026 federal and dinner-changing holidays on their dates', () => {
    expect(Object.fromEntries(holidaysInYear(2026))).toEqual({
      '2026-01-01': "New Year's Day",
      '2026-01-19': 'MLK Day',
      '2026-02-14': "Valentine's Day",
      '2026-02-16': "Presidents' Day",
      '2026-04-05': 'Easter',
      '2026-05-10': "Mother's Day",
      '2026-05-25': 'Memorial Day',
      '2026-06-21': "Father's Day",
      '2026-06-19': 'Juneteenth',
      '2026-07-04': 'Independence Day',
      '2026-09-07': 'Labor Day',
      '2026-10-12': 'Columbus Day',
      '2026-10-31': 'Halloween',
      '2026-11-11': 'Veterans Day',
      '2026-11-26': 'Thanksgiving',
      '2026-12-24': 'Christmas Eve',
      '2026-12-25': 'Christmas',
      '2026-12-31': "New Year's Eve",
    });
  });

  it('computes the moving holidays in other years', () => {
    expect(holidayOn('2027-11-25')).toBe('Thanksgiving');
    expect(holidayOn('2025-11-27')).toBe('Thanksgiving');
    expect(holidayOn('2027-05-31')).toBe('Memorial Day'); // May has five Mondays
    expect(holidayOn('2028-01-17')).toBe('MLK Day');
    expect(holidayOn('2030-09-02')).toBe('Labor Day');
  });

  it('finds Easter for known years', () => {
    expect(easter(2024)).toBe('2024-03-31');
    expect(easter(2025)).toBe('2025-04-20');
    expect(easter(2027)).toBe('2027-03-28');
    expect(easter(2038)).toBe('2038-04-25');
    expect(easter(2285)).toBe('2285-03-22');
  });

  it('is null on ordinary days and marks the actual date, not the observed one', () => {
    expect(holidayOn('2026-11-10')).toBeNull();
    expect(holidayOn('2026-07-03')).toBeNull(); // July 4, 2026 is a Saturday
    expect(holidayOn('2026-07-04')).toBe('Independence Day');
  });
});

describe('food days', () => {
  it('lists 37 food days in a year, each with an emoji and no "National"', () => {
    const all = [...foodDaysInYear(2026).values()].flat();
    expect(all).toHaveLength(37);
    for (const d of all) {
      expect(d.emoji).not.toBe('');
      expect(d.name).not.toMatch(/National/);
    }
  });

  it('marks fixed food days on their dates', () => {
    expect(foodDaysOn('2026-01-04')).toEqual([{ name: 'Spaghetti Day', emoji: '🍝' }]);
    expect(foodDaysOn('2026-10-04')).toEqual([{ name: 'Taco Day', emoji: '🌮' }]);
    expect(foodDaysOn('2026-12-14')).toEqual([{ name: 'Bouillabaisse Day', emoji: '🍲' }]);
    expect(foodDaysOn('2026-11-10')).toEqual([]);
  });

  it('computes the moving food days', () => {
    // Pancake Day is Shrove Tuesday, 47 days before Easter.
    expect(foodDaysOn('2026-02-17').map((d) => d.name)).toEqual(['Pancake Day']);
    expect(foodDaysOn('2025-03-04').map((d) => d.name)).toEqual(['Pancake Day']);
    expect(foodDaysOn('2026-02-26').map((d) => d.name)).toEqual(['Chili Day']); // 4th Thursday
    expect(foodDaysOn('2026-06-05').map((d) => d.name)).toEqual(['Donut Day']); // 1st Friday
    expect(foodDaysOn('2026-07-19').map((d) => d.name)).toEqual(['Ice Cream Day']); // 3rd Sunday
    expect(foodDaysOn('2026-08-07').map((d) => d.name)).toEqual(['International Beer Day']);
  });

  it('keeps every food day when two share a date', () => {
    // 2027: Shrove Tuesday is Feb 9, Pizza Day.
    expect(foodDaysOn('2027-02-09').map((d) => d.name)).toEqual(['Pizza Day', 'Pancake Day']);
    // 2027: June 4 is the first Friday, Cheese Day and Donut Day.
    expect(foodDaysOn('2027-06-04').map((d) => d.name)).toEqual(['Donut Day', 'Cheese Day']);
  });
});

describe('day marks', () => {
  const both = { holidays: true, foodDays: true };
  const holidaysOnly = { holidays: true, foodDays: false };
  const foodDaysOnly = { holidays: false, foodDays: true };

  it('puts the holiday first, then food days when they are shown', () => {
    // May 28, 2029 is Memorial Day and Hamburger Day.
    expect(dayMarks('2029-05-28', both)).toEqual([
      { name: 'Memorial Day' },
      { name: 'Hamburger Day', emoji: '🍔' },
    ]);
    expect(dayMarks('2029-05-28', holidaysOnly)).toEqual([{ name: 'Memorial Day' }]);
    expect(dayMarks('2026-07-04', both)).toEqual([{ name: 'Independence Day' }]);
    expect(dayMarks('2026-03-17', both)).toEqual([{ name: "St. Patrick's Day", emoji: '☘️' }]);
    expect(dayMarks('2026-03-17', holidaysOnly)).toEqual([]);
    expect(dayMarks('2026-11-26', holidaysOnly)).toEqual([{ name: 'Thanksgiving' }]);
  });

  it('leaves out the holiday when holidays are turned off, keeping food days', () => {
    expect(dayMarks('2029-05-28', foodDaysOnly)).toEqual([{ name: 'Hamburger Day', emoji: '🍔' }]);
    expect(dayMarks('2026-11-26', foodDaysOnly)).toEqual([]);
    expect(dayMarks('2029-05-28', { holidays: false, foodDays: false })).toEqual([]);
  });

  it('joins names without emoji for labels', () => {
    expect(dayMarksText(dayMarks('2027-02-09', both))).toBe('Pizza Day · Pancake Day');
    expect(dayMarksText([])).toBe('');
  });
});
