import { describe, expect, it } from 'vitest';
import {
  byDayOrder,
  nextPosition,
  placeInDay,
  checkAddCook,
  checkDeleteDish,
  checkDishLink,
  checkFeedbackAllowed,
  checkMoveCook,
  checkRemovePerson,
  compareDishes,
  cookStats,
  dishStats,
  hasActivity,
  isFeedbackEmpty,
  matchesQuery,
  mean1,
  normalizeDishName,
  perPersonAverages,
  pickCover,
  removeCookWarning,
} from '../../src/shared/rules';
import type { CookRow, FeedbackRow, PersonRow, PhotoRow } from '../../src/shared/types';

const person = (id: string, name: string, order: number): PersonRow => ({
  id,
  householdId: 'h',
  name,
  notes: '',
  createdAt: `2026-01-01T00:00:0${order}.000Z`,
});
const penny = person('p1', 'Penny', 0);
const theo = person('p2', 'Theo', 1);
const hana = person('p3', 'Hana', 2);
const people = [hana, penny, theo]; // deliberately out of order

const fb = (
  cookId: string,
  personId: string,
  stars: number | null,
  comment = '',
  madeIt = false,
): FeedbackRow => ({ cookId, personId, stars, comment, madeIt, updatedAt: '' });

const cook = (id: string, date: string): CookRow => ({
  id,
  householdId: 'h',
  dishId: 'd',
  date,
  position: 0,
  createdAt: '',
});

const photo = (id: string, createdAt: string, dishId: string | null = null): PhotoRow => ({
  id,
  householdId: 'h',
  cookId: dishId ? null : 'c',
  dishId,
  sourceUrl: null,
  createdAt,
});

describe('mean1', () => {
  it('rounds to one decimal and is null for no values', () => {
    expect(mean1([5, 5, 2])).toBe(4);
    expect(mean1([4, 5, 4])).toBe(4.3);
    expect(mean1([3, 4])).toBe(3.5);
    expect(mean1([])).toBeNull();
  });
});

describe('activity', () => {
  it('an all-empty feedback row is empty', () => {
    expect(isFeedbackEmpty({ stars: null, comment: '  ', madeIt: false })).toBe(true);
    expect(isFeedbackEmpty({ stars: 3, comment: '', madeIt: false })).toBe(false);
    expect(isFeedbackEmpty({ stars: null, comment: 'dry', madeIt: false })).toBe(false);
    expect(isFeedbackEmpty({ stars: null, comment: '', madeIt: true })).toBe(false);
  });

  it('stars, a comment, "I made it" or a photo each count as activity', () => {
    expect(hasActivity([], 0)).toBe(false);
    expect(hasActivity([fb('c', 'p1', null)], 0)).toBe(false);
    expect(hasActivity([fb('c', 'p1', 4)], 0)).toBe(true);
    expect(hasActivity([fb('c', 'p1', null, 'salty')], 0)).toBe(true);
    expect(hasActivity([fb('c', 'p1', null, '', true)], 0)).toBe(true);
    expect(hasActivity([], 1)).toBe(true);
  });
});

describe('cookStats', () => {
  it('derives average, counts and made by in household order', () => {
    const s = cookStats(
      [fb('c', 'p3', 2, 'too spicy', true), fb('c', 'p1', 5, '', true), fb('c', 'p2', 5)],
      1,
      people,
    );
    expect(s).toEqual({
      average: 4,
      ratingCount: 3,
      commentCount: 1,
      photoCount: 1,
      madeBy: [
        { id: 'p1', name: 'Penny' },
        { id: 'p3', name: 'Hana' },
      ],
      hasActivity: true,
    });
  });

  it('is empty for a cook with no feedback', () => {
    const s = cookStats([], 0, people);
    expect(s.average).toBeNull();
    expect(s.ratingCount).toBe(0);
    expect(s.madeBy).toEqual([]);
    expect(s.hasActivity).toBe(false);
  });
});

describe('dishStats', () => {
  const feedback: Record<string, FeedbackRow[]> = {
    a: [fb('a', 'p1', 5), fb('a', 'p2', 4)],
    b: [], // past, nobody left feedback
    c: [fb('c', 'p1', null, '', true)], // made, not rated
    d: [fb('d', 'p1', 3)],
  };
  const photos: Record<string, number> = { b: 0 };
  const cooks = [
    cook('a', '2026-10-01'),
    cook('b', '2026-11-01'),
    cook('c', '2026-10-20'),
    cook('d', '2026-09-01'),
  ];

  it('counts every past cook, rated or not, and averages every rating', () => {
    const s = dishStats(
      cooks,
      (id) => feedback[id] ?? [],
      (id) => photos[id] ?? 0,
      '2026-11-10',
    );
    expect(s).toEqual({ average: 4, ratingCount: 3, timesCooked: 4, lastCooked: '2026-11-01' });
  });

  it("counts today's cook only once it has activity, and never a day to come", () => {
    const stats = (date: string, photoCount = 0) =>
      dishStats(
        [cook('b', date)],
        () => [],
        () => photoCount,
        '2026-11-10',
      );
    expect(stats('2026-11-09')).toMatchObject({ timesCooked: 1, lastCooked: '2026-11-09' });
    expect(stats('2026-11-10')).toMatchObject({ timesCooked: 0, lastCooked: null });
    expect(stats('2026-11-10', 1)).toMatchObject({ timesCooked: 1, lastCooked: '2026-11-10' });
    expect(stats('2026-11-11')).toMatchObject({ timesCooked: 0, lastCooked: null });
  });

  it('a photo alone makes today count', () => {
    const s = dishStats(
      [cook('b', '2026-11-01')],
      () => [],
      () => 1,
      '2026-11-01',
    );
    expect(s.timesCooked).toBe(1);
    expect(s.lastCooked).toBe('2026-11-01');
    expect(s.average).toBeNull();
  });

  it('is empty for a never-cooked dish', () => {
    expect(
      dishStats(
        [],
        () => [],
        () => 0,
        '2026-11-10',
      ),
    ).toEqual({
      average: null,
      ratingCount: 0,
      timesCooked: 0,
      lastCooked: null,
    });
  });
});

describe('perPersonAverages', () => {
  it('shows a split verdict per person, in household order, skipping non-raters', () => {
    const rows = [
      fb('a', 'p3', 2),
      fb('a', 'p1', 5),
      fb('b', 'p1', 4),
      fb('a', 'p2', 5),
      fb('b', 'p3', 3),
      fb('b', 'p2', null, 'nice', true),
    ];
    expect(perPersonAverages(rows, people)).toEqual([
      { person: { id: 'p1', name: 'Penny' }, average: 4.5, count: 2 },
      { person: { id: 'p2', name: 'Theo' }, average: 5, count: 1 },
      { person: { id: 'p3', name: 'Hana' }, average: 2.5, count: 2 },
    ]);
    expect(perPersonAverages([fb('a', 'p1', 4)], people)).toHaveLength(1);
  });
});

describe('pickCover', () => {
  const dishPhoto = photo('dish', '2026-01-01', 'd');
  it("prefers the dish's own photo", () => {
    expect(
      pickCover(dishPhoto, [{ photo: photo('x', '2026-02-01'), cookDate: '2026-02-01' }]),
    ).toBe(dishPhoto);
  });
  it('else the newest photo of the most recent cook with one', () => {
    const older = photo('older', '2026-03-01T10:00');
    const newer = photo('newer', '2026-03-01T11:00');
    const earlierCook = photo('earlier', '2026-04-01');
    const picked = pickCover(null, [
      { photo: earlierCook, cookDate: '2026-02-01' },
      { photo: older, cookDate: '2026-03-01' },
      { photo: newer, cookDate: '2026-03-01' },
    ]);
    expect(picked?.id).toBe('newer');
  });
  it('else null', () => {
    expect(pickCover(null, [])).toBeNull();
  });
});

describe('dish names and search', () => {
  it('normalizes ignoring case and surrounding spaces', () => {
    expect(normalizeDishName('  Ravioli ')).toBe(normalizeDishName('ravioli'));
    expect(normalizeDishName('Fish  tacos')).not.toBe(normalizeDishName('fish tacos'));
  });

  it('matches names containing the query, ignoring case', () => {
    expect(matchesQuery('Classic risotto', 'RIS')).toBe(true);
    expect(matchesQuery('Classic risotto', 'sotto')).toBe(true);
    expect(matchesQuery('Classic risotto', 'rav')).toBe(false);
    expect(matchesQuery('Anything', '  ')).toBe(true);
  });

  const item = (name: string, lastCooked: string | null, average: number | null = null) => ({
    name,
    stats: { lastCooked, average },
  });

  it('relevance: names starting with the query first, then most recently cooked', () => {
    const items = [
      item('Chicken tikka masala', '2026-11-05'),
      item('Grilled chicken thighs', '2026-11-07'),
      item('Chickpea curry', null),
      item('Chicken soup', '2026-10-01'),
    ];
    expect(items.sort(compareDishes('relevance', 'chi')).map((i) => i.name)).toEqual([
      'Chicken tikka masala',
      'Chicken soup',
      'Chickpea curry',
      'Grilled chicken thighs',
    ]);
  });

  it('other sorts: name, highest average, most recent', () => {
    const items = [item('b', '2026-01-02', 3), item('A', null, null), item('c', '2026-01-03', 4.5)];
    expect([...items].sort(compareDishes('name')).map((i) => i.name)).toEqual(['A', 'b', 'c']);
    expect([...items].sort(compareDishes('average')).map((i) => i.name)).toEqual(['c', 'b', 'A']);
    expect([...items].sort(compareDishes('recent')).map((i) => i.name)).toEqual(['c', 'b', 'A']);
    const added = [
      { ...items[0]!, createdAt: '2026-03-01T00:00:00Z' },
      { ...items[1]!, createdAt: '2026-05-01T00:00:00Z' },
      { ...items[2]!, createdAt: '2026-03-01T00:00:00Z' },
    ];
    expect(added.sort(compareDishes('added')).map((i) => i.name)).toEqual(['A', 'b', 'c']);
  });
});

describe('guards', () => {
  it('a dish cannot be on the same day twice', () => {
    expect(checkAddCook({ dishAlreadyOnDay: false }).ok).toBe(true);
    expect(checkAddCook({ dishAlreadyOnDay: true })).toMatchObject({ ok: false, code: 'conflict' });
  });

  it('moving: not onto a day with the same dish, and not into the future once it has feedback', () => {
    const base = { today: '2026-11-10', hasActivity: false, dishAlreadyOnTarget: false };
    expect(checkMoveCook({ ...base, targetDate: '2026-11-12' }).ok).toBe(true);
    expect(
      checkMoveCook({ ...base, targetDate: '2026-11-12', dishAlreadyOnTarget: true }),
    ).toMatchObject({
      code: 'conflict',
    });
    expect(checkMoveCook({ ...base, targetDate: '2026-11-12', hasActivity: true })).toMatchObject({
      code: 'rule',
    });
    expect(checkMoveCook({ ...base, targetDate: '2026-11-10', hasActivity: true }).ok).toBe(true);
    expect(checkMoveCook({ ...base, targetDate: '2026-11-01', hasActivity: true }).ok).toBe(true);
  });

  it('feedback only from the cook’s day onward, with no cutoff', () => {
    expect(checkFeedbackAllowed('2026-11-10', '2026-11-10').ok).toBe(true);
    expect(checkFeedbackAllowed('2025-01-01', '2026-11-10').ok).toBe(true);
    expect(checkFeedbackAllowed('2026-11-11', '2026-11-10')).toMatchObject({ code: 'rule' });
  });

  it('only never-cooked dishes and people with no feedback can be deleted', () => {
    expect(checkDeleteDish(0).ok).toBe(true);
    expect(checkDeleteDish(1)).toMatchObject({ code: 'rule' });
    expect(checkRemovePerson(0).ok).toBe(true);
    expect(checkRemovePerson(2)).toMatchObject({ code: 'rule' });
  });

  it('a dish link is an http or https address, or nothing', () => {
    for (const fine of [
      null,
      undefined,
      '',
      '   ',
      'https://example.com/soup',
      'http://example.com',
      ' HTTPS://Example.com/Soup?x=1#top ',
    ]) {
      expect(checkDishLink(fine).ok).toBe(true);
    }
    for (const refused of [
      'javascript:alert(1)',
      ' JavaScript:alert(1)',
      '\tjavascript:alert(1)',
      'data:text/html,<p>hi</p>',
      'file:///etc/passwd',
      'ftp://example.com/soup',
      'mailto:someone@example.com',
      'example.com/soup',
      '//example.com/soup',
      '/dishes/d-soup',
      'soup',
    ]) {
      expect(checkDishLink(refused)).toEqual({
        ok: false,
        code: 'invalid',
        message: 'A link has to start with http:// or https://.',
      });
    }
  });
});

describe('removeCookWarning', () => {
  const stats = (over: Partial<Parameters<typeof removeCookWarning>[0]>) => ({
    average: null,
    ratingCount: 0,
    commentCount: 0,
    photoCount: 0,
    madeBy: [],
    hasActivity: true,
    ...over,
  });

  it('is null with no activity, so removal needs no confirmation', () => {
    expect(removeCookWarning(stats({ hasActivity: false }))).toBeNull();
  });

  it('spells out what will be lost', () => {
    expect(removeCookWarning(stats({ ratingCount: 3, photoCount: 1 }))).toBe(
      'This deletes 3 ratings and 1 photo.',
    );
    expect(removeCookWarning(stats({ ratingCount: 1, commentCount: 2, photoCount: 2 }))).toBe(
      'This deletes 1 rating, 2 comments and 2 photos.',
    );
    expect(removeCookWarning(stats({ madeBy: [{ id: 'p1', name: 'Penny' }] }))).toBe(
      'This deletes who made it.',
    );
  });
});

describe('order within a day', () => {
  it('placeInDay takes the cook out and puts it at the index, or last', () => {
    expect(placeInDay(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
    expect(placeInDay(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
    expect(placeInDay(['a', 'b', 'c'], 'a')).toEqual(['b', 'c', 'a']);
    expect(placeInDay(['a', 'b'], 'x', 1)).toEqual(['a', 'x', 'b']);
    expect(placeInDay(['a', 'b'], 'x', 7)).toEqual(['a', 'b', 'x']);
    expect(placeInDay([], 'x')).toEqual(['x']);
  });

  it('nextPosition is after everything on the day', () => {
    expect(nextPosition([])).toBe(0);
    expect(nextPosition([{ position: 0 }, { position: 4 }])).toBe(5);
  });

  it('byDayOrder sorts by position, then the order added', () => {
    const rows = [
      { id: 'b', position: 1, createdAt: '1' },
      { id: 'c', position: 0, createdAt: '2' },
      { id: 'a', position: 0, createdAt: '2' },
      { id: 'd', position: 0, createdAt: '1' },
    ];
    expect(rows.sort(byDayOrder).map((r) => r.id)).toEqual(['d', 'a', 'c', 'b']);
  });
});
