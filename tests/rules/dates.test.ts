import { describe, expect, it } from 'vitest';
import {
  addDays,
  dateRange,
  dayState,
  daysBetween,
  formatAgo,
  formatRange,
  isIsoDate,
  mondayOnOrBefore,
  planSpan,
  planStepsFor,
  todayIn,
} from '../../src/shared/dates';

describe('dates', () => {
  it('adds days across months, years and DST changes', () => {
    expect(addDays('2026-11-10', 1)).toBe('2026-11-11');
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(addDays('2026-11-01', -1)).toBe('2026-10-31');
  });

  it('ranges and differences', () => {
    expect(dateRange('2026-11-10', '2026-11-12')).toEqual([
      '2026-11-10',
      '2026-11-11',
      '2026-11-12',
    ]);
    expect(dateRange('2026-11-12', '2026-11-10')).toEqual([]);
    expect(daysBetween('2026-11-10', '2026-11-17')).toBe(7);
  });

  it('validates dates', () => {
    expect(isIsoDate('2026-11-10')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('11/10/2026')).toBe(false);
  });

  it('today follows the household time zone and changes at local midnight', () => {
    const lateEveningLA = new Date('2026-11-11T07:30:00Z'); // 11:30pm Nov 10 in LA
    expect(todayIn('America/Los_Angeles', lateEveningLA)).toBe('2026-11-10');
    expect(todayIn('Europe/London', lateEveningLA)).toBe('2026-11-11');
    const justAfterMidnightLA = new Date('2026-11-11T08:00:30Z');
    expect(todayIn('America/Los_Angeles', justAfterMidnightLA)).toBe('2026-11-11');
  });

  it('weeks start on the most recent Monday', () => {
    expect(mondayOnOrBefore('2026-11-09')).toBe('2026-11-09'); // Monday
    expect(mondayOnOrBefore('2026-11-10')).toBe('2026-11-09'); // Tuesday
    expect(mondayOnOrBefore('2026-11-15')).toBe('2026-11-09'); // Sunday
    expect(mondayOnOrBefore('2027-01-01')).toBe('2026-12-28'); // across a year
  });

  it('the Plan spans yesterday, today and the next seven days, whatever the weekday', () => {
    // Tuesday.
    expect(planSpan('2026-11-24')).toEqual({ from: '2026-11-23', to: '2026-12-01' });
    expect(dateRange('2026-11-23', '2026-12-01')).toHaveLength(9);
    // Sunday and Monday start from yesterday too, not from a Monday.
    expect(planSpan('2026-11-29')).toEqual({ from: '2026-11-28', to: '2026-12-06' });
    expect(planSpan('2026-11-30')).toEqual({ from: '2026-11-29', to: '2026-12-07' });
    // Across a year.
    expect(planSpan('2026-12-31')).toEqual({ from: '2026-12-30', to: '2027-01-07' });
  });

  it('"Earlier" and "Show more" extend the Plan in steps of seven days', () => {
    const today = '2026-11-24';
    expect(planSpan(today, { earlier: 1, later: 0 })).toEqual({
      from: '2026-11-16',
      to: '2026-12-01',
    });
    expect(planSpan(today, { earlier: 0, later: 1 })).toEqual({
      from: '2026-11-23',
      to: '2026-12-08',
    });
    expect(planSpan(today, { earlier: 2, later: 3 })).toEqual({
      from: '2026-11-09',
      to: '2026-12-22',
    });
    const { from, to } = planSpan(today, { earlier: 2, later: 3 });
    expect(dateRange(from, to)).toHaveLength(9 + 7 * 5);
  });

  it('finds the fewest steps that bring a day into the Plan', () => {
    const today = '2026-11-24';
    // Already in the span: yesterday, today, the last day.
    for (const date of ['2026-11-23', '2026-11-24', '2026-12-01']) {
      expect(planStepsFor(today, date)).toEqual({ earlier: 0, later: 0 });
    }
    expect(planStepsFor(today, '2026-11-22')).toEqual({ earlier: 1, later: 0 });
    expect(planStepsFor(today, '2026-11-16')).toEqual({ earlier: 1, later: 0 });
    expect(planStepsFor(today, '2026-11-15')).toEqual({ earlier: 2, later: 0 });
    expect(planStepsFor(today, '2026-12-02')).toEqual({ earlier: 0, later: 1 });
    expect(planStepsFor(today, '2026-12-08')).toEqual({ earlier: 0, later: 1 });
    expect(planStepsFor(today, '2026-12-09')).toEqual({ earlier: 0, later: 2 });
    // The span those steps give always holds the day.
    for (const date of ['2026-10-01', '2026-11-15', '2026-12-09', '2027-02-14']) {
      const { from, to } = planSpan(today, planStepsFor(today, date));
      expect(from <= date && date <= to).toBe(true);
    }
  });

  it('day states', () => {
    expect(dayState('2026-11-09', '2026-11-10')).toBe('past');
    expect(dayState('2026-11-10', '2026-11-10')).toBe('today');
    expect(dayState('2026-11-11', '2026-11-10')).toBe('future');
  });

  it('formats', () => {
    expect(formatRange('2026-11-10', '2026-11-16')).toBe('Nov 10–16');
    expect(formatRange('2026-11-28', '2026-12-04')).toBe('Nov 28 – Dec 4');
    expect(formatAgo('2026-11-10', '2026-11-10')).toBe('today');
    expect(formatAgo('2026-11-09', '2026-11-10')).toBe('yesterday');
    expect(formatAgo('2026-11-05', '2026-11-10')).toBe('5 days ago');
    expect(formatAgo('2026-10-20', '2026-11-10')).toBe('3 weeks ago');
    expect(formatAgo('2026-07-01', '2026-11-10')).toBe('4 months ago');
  });
});
