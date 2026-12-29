/**
 * Still to rate (design section 5): the dinners of the last seven days a
 * person has given no stars to. The rule, and the view on the dev dataset.
 */
import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import { buildFixtures } from '../../src/shared/fixtures';
import { STILL_TO_RATE_DAYS, stillToRateDates } from '../../src/shared/rules';
import { StillToRateView } from '../../src/shared/types';
import { createViews, serverPhotoUrls } from '../../src/shared/views';

const today = '2026-11-10';
const cook = (id: string, offset: number) => ({ id, date: addDays(today, offset) });
const starred =
  (...ids: string[]) =>
  (cookId: string) =>
    ids.includes(cookId);

describe('stillToRateDates', () => {
  it('lists the days before today with a dish and no stars from the person, newest first', () => {
    const cooks = [cook('a', -3), cook('b', -1), cook('c', -2)];
    expect(stillToRateDates(cooks, starred('c'), today)).toEqual([
      addDays(today, -1),
      addDays(today, -3),
    ]);
  });

  it('stars on any one dish take the whole day off', () => {
    const cooks = [cook('main', -1), cook('salad', -1), cook('pie', -1)];
    expect(stillToRateDates(cooks, starred(), today)).toEqual([addDays(today, -1)]);
    expect(stillToRateDates(cooks, starred('salad'), today)).toEqual([]);
  });

  it('never today or a day to come', () => {
    expect(stillToRateDates([cook('a', 0), cook('b', 1)], starred(), today)).toEqual([]);
  });

  it('drops a day once it is more than seven days back', () => {
    expect(STILL_TO_RATE_DAYS).toBe(7);
    const cooks = [cook('seven', -7), cook('eight', -8)];
    expect(stillToRateDates(cooks, starred(), today)).toEqual([addDays(today, -7)]);
  });

  it('a day with no dish is not on it', () => {
    expect(stillToRateDates([], starred(), today)).toEqual([]);
  });
});

describe('the still to rate view on the fixtures', () => {
  const rows = buildFixtures(today);
  const views = createViews(rows, serverPhotoUrls);
  const idOf = (name: string) => rows.people.find((p) => p.name === name)!.id;
  const daysOf = (name: string) => views.stillToRate(idOf(name), today).days;

  it('validates against the contract', () => {
    for (const p of rows.people) StillToRateView.parse(views.stillToRate(p.id, today));
  });

  it('shows Penny the dinner the others rated and she did not, with its dishes in order', () => {
    expect(daysOf('Penny')).toHaveLength(1);
    const [day] = daysOf('Penny');
    expect(day!.date).toBe(addDays(today, -3));
    expect(day!.dishes.map((d) => d.name)).toEqual(['Grilled chicken thighs', 'Ravioli']);
  });

  it('is each person’s own: Theo has rated every dinner, Hana missed two', () => {
    expect(daysOf('Theo')).toEqual([]);
    expect(daysOf('Hana').map((d) => d.date)).toEqual([addDays(today, -1), addDays(today, -4)]);
  });

  it('leaves out a day with only a note, today, and a dinner over a week back', () => {
    const dates = rows.people.flatMap((p) => daysOf(p.name).map((d) => d.date));
    expect(dates).not.toContain(addDays(today, -2)); // "Leftovers", no dish
    expect(dates).not.toContain(today);
    expect(dates).not.toContain(addDays(today, -8)); // the shakshuka nobody rated
  });

  it('a comment or "I made it" without stars does not count as rating', () => {
    const penny = idOf('Penny');
    const withComment = createViews(
      {
        ...rows,
        feedback: [
          ...rows.feedback,
          {
            cookId: 'c-12',
            personId: penny,
            stars: null,
            comment: 'Good',
            madeIt: true,
            updatedAt: '',
          },
        ],
      },
      serverPhotoUrls,
    );
    expect(withComment.stillToRate(penny, today).days).toHaveLength(1);
  });

  it('gives nobody’s list to someone who is not in the household', () => {
    expect(views.stillToRate('nobody', today)).toEqual({ today, days: [] });
  });
});
