/**
 * Suggested dishes (design section 5, Suggestions): each part's points, which
 * dishes are suggested and in what order, the reason, and its line.
 */
import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import { buildFixtures } from '../../src/shared/fixtures';
import {
  freshFoods,
  neverPoints,
  restedPoints,
  scoreDishes,
  suggestDishes,
  suggestionLine,
  suggestionLineText,
  type SuggestionCandidate,
} from '../../src/shared/suggestions';
import { SuggestionReason, SuggestionsView } from '../../src/shared/types';
import { createViews, serverPhotoUrls } from '../../src/shared/views';

// A Monday, so the days ahead have known names.
const today = '2026-12-07';
const day = (offset: number) => addDays(today, offset);

let seq = 0;
/** A dish added `added` days ago (120 unless given): long enough that never had gives nothing. */
function dish(
  name: string,
  over: {
    added?: number;
    ingredients?: string[];
    average?: number | null;
    archived?: boolean;
  } = {},
): SuggestionCandidate {
  seq += 1;
  const addedOn = day(-(over.added ?? 120));
  return {
    id: `d-${seq}`,
    name,
    createdAt: `${addedOn}T18:00:${String(seq % 60).padStart(2, '0')}.000Z`,
    addedOn,
    archived: over.archived ?? false,
    ingredients: over.ingredients ?? [],
    average: over.average ?? null,
  };
}
const on = (d: SuggestionCandidate, offset: number, position = 0) => ({
  dishId: d.id,
  date: day(offset),
  position,
});
const names = (list: { dish: SuggestionCandidate }[]) => list.map((s) => s.dish.name);

describe('never had', () => {
  it('is 3 on the day a dish is added and halves every 14 days', () => {
    expect(neverPoints(today, today)).toBe(3);
    expect(neverPoints(day(-14), today)).toBeCloseTo(1.5, 10);
    expect(neverPoints(day(-28), today)).toBeCloseTo(0.75, 10);
    // A dish dated after today (a clock that was ahead) is as if added today.
    expect(neverPoints(day(1), today)).toBe(3);
  });

  it('is nothing once the dish has been had, rated or not', () => {
    const fresh = dish('Fresh', { added: 0 });
    const had = dish('Had', { added: 10 });
    const scored = scoreDishes([fresh, had], [on(had, -8)], today);
    expect(scored.find((s) => s.dish === fresh)!.points.never).toBe(3);
    expect(scored.find((s) => s.dish === had)!.points.never).toBe(0);
  });

  it('is the same whatever the dish has to cook from', () => {
    const named = dish('Only a name', { added: 3 });
    const listed = dish('With a list', { added: 3, ingredients: ['2 pounds leeks'] });
    const [a, b] = scoreDishes([named, listed], [], today);
    expect(a!.score).toBe(b!.score);
  });
});

describe('liked and rested', () => {
  it('is nothing until 14 days after the dish was last had, full at 42', () => {
    expect(restedPoints(day(-8), today, 5)).toBe(0);
    expect(restedPoints(day(-14), today, 5)).toBe(0);
    expect(restedPoints(day(-28), today, 5)).toBeCloseTo(1.5, 10);
    expect(restedPoints(day(-42), today, 5)).toBe(3);
    expect(restedPoints(day(-300), today, 5)).toBe(3);
  });

  it('is multiplied by how well the dish is liked: 3.0 nothing, 4.0 half, 5.0 full', () => {
    expect(restedPoints(day(-42), today, 2)).toBe(0);
    expect(restedPoints(day(-42), today, 3)).toBe(0);
    expect(restedPoints(day(-42), today, 4)).toBe(1.5);
    expect(restedPoints(day(-42), today, 5)).toBe(3);
  });

  it('counts a dish that was had and never rated as 4.0', () => {
    expect(restedPoints(day(-42), today, null)).toBe(1.5);
  });

  it('counts an unrated past day as had', () => {
    // Planned 30 days ago and never rated: last had then, not "never had".
    const turkey = dish('Turkey', { added: 40 });
    const [scored] = scoreDishes([turkey], [on(turkey, -30)], today);
    expect(scored!.points.never).toBe(0);
    expect(scored!.points.rested).toBeCloseTo(3 * (16 / 28) * 0.5, 10);
    expect(scored!.reason).toEqual({ part: 'rested', lastHad: day(-30) });
  });

  it('takes the latest past day as last had', () => {
    const d = dish('Twice', { average: 5 });
    const [scored] = scoreDishes([d], [on(d, -60), on(d, -20), on(d, -45)], today);
    expect(scored!.reason).toEqual({ part: 'rested', lastHad: day(-20) });
  });
});

describe('shared foods', () => {
  it('reads the fresh foods of a list: produce, meat and seafood, dairy and eggs', () => {
    const foods = freshFoods([
      'For the sauce:',
      '2 pounds leeks, sliced',
      '1 pound ground lamb',
      '1/2 cup sour cream',
      '2 tablespoons olive oil',
      '1 teaspoon cumin seeds',
      '1 (14-ounce) can tomatoes',
      '1 cup water',
      'Leeks, to serve',
    ]);
    expect([...foods]).toEqual([
      ['leek', 'leeks'],
      ['ground lamb', 'ground lamb'],
      ['sour cream', 'sour cream'],
    ]);
  });

  it('writes a food as the recipe does, without the capital of a line that starts with it', () => {
    expect([...freshFoods(['Lettuce leaves', '1 ounce Parmesan, grated']).values()]).toEqual([
      'lettuce leaves',
      'Parmesan',
    ]);
  });

  it('gives a dish that shares a fresh food with a planned dish up to 5 points', () => {
    const planned = dish('Planned', { ingredients: ['2 leeks', '1 cup arborio rice'] });
    const shares = dish('Shares', { ingredients: ['3 leeks, sliced', '1 cup arborio rice'] });
    const other = dish('Other', { ingredients: ['1 fennel bulb'] });
    const none = dish('No list');
    const scored = scoreDishes([planned, shares, other, none], [on(planned, 2)], today);
    // Only these two use leeks: 2 / 2 = 1, the whole 5 points. Rice is not fresh.
    expect(scored.find((s) => s.dish === shares)!.points.shares).toBe(5);
    expect(scored.find((s) => s.dish === other)!.points.shares).toBe(0);
    expect(scored.find((s) => s.dish === none)!.points.shares).toBe(0);
  });

  it('matches foods ignoring case and plurals, and no further', () => {
    const planned = dish('Planned', { ingredients: ['1 Onion, chopped'] });
    const same = dish('Same', { ingredients: ['2 large onions'] });
    const red = dish('Red', { ingredients: ['1 red onion'] });
    const scored = scoreDishes([planned, same, red], [on(planned, 0)], today);
    expect(scored.find((s) => s.dish === same)!.points.shares).toBe(5);
    expect(scored.find((s) => s.dish === red)!.points.shares).toBe(0);
  });

  it('counts only the plan of today and the next 13 days', () => {
    const near = dish('Near', { ingredients: ['2 leeks'] });
    const far = dish('Far', { ingredients: ['1 fennel bulb'] });
    const past = dish('Past', { ingredients: ['4 beets'] });
    const a = dish('A', { ingredients: ['1 leek'] });
    const b = dish('B', { ingredients: ['2 fennel bulbs'] });
    const c = dish('C', { ingredients: ['2 beets'] });
    const scored = scoreDishes(
      [near, far, past, a, b, c],
      [on(near, 13), on(far, 14), on(past, -1)],
      today,
    );
    expect(scored.find((s) => s.dish === a)!.points.shares).toBe(5);
    expect(scored.find((s) => s.dish === b)!.points.shares).toBe(0);
    expect(scored.find((s) => s.dish === c)!.points.shares).toBe(0);
  });

  it('counts a rarer food for more, adds foods up, and stops at 1', () => {
    const planned = dish('Planned', { ingredients: ['1 leek', '1 fennel bulb', '2 beets'] });
    // Leek: four dishes use it, so 2/4. Fennel: three, 2/3. Beets: two, 1.
    const leek = dish('Leek', { ingredients: ['2 leeks'] });
    const leek2 = dish('Leek too', { ingredients: ['3 leeks'] });
    const both = dish('Leek and fennel', { ingredients: ['1 leek', '1 fennel bulb'] });
    const fennel = dish('Fennel', { ingredients: ['1 fennel bulb'] });
    const beets = dish('Beets', { ingredients: ['3 beets'] });
    const scored = scoreDishes(
      [planned, leek, leek2, both, fennel, beets],
      [on(planned, 1)],
      today,
    );
    const shares = (d: SuggestionCandidate) => scored.find((s) => s.dish === d)!.points.shares;
    expect(shares(leek)).toBeCloseTo(5 * (2 / 4), 10);
    expect(shares(fennel)).toBeCloseTo(5 * (2 / 3), 10);
    expect(shares(beets)).toBe(5);
    // 2/4 + 2/3 is over 1: capped, so two shared foods never give more than 5 points.
    expect(shares(both)).toBe(5);
  });

  it('leaves out a food most dishes use, but only in a collection large enough', () => {
    const garlic = '2 cloves garlic';
    const planned = dish('Planned', { ingredients: [garlic, '1 leek'] });
    // Four dishes, all with garlic: under five, so nothing is a staple.
    const small = [planned, ...[1, 2, 3].map((i) => dish(`G${i}`, { ingredients: [garlic] }))];
    const few = scoreDishes(small, [on(planned, 0)], today);
    expect(few.every((s) => s.points.shares > 0)).toBe(true);

    // Twenty dishes with a list, six of them with garlic: over a fifth, and at least five.
    const more = [
      ...small,
      ...[4, 5].map((i) => dish(`G${i}`, { ingredients: [garlic] })),
      ...Array.from({ length: 14 }, (_, i) => dish(`Plain ${i}`, { ingredients: ['1 beet'] })),
    ];
    const many = scoreDishes(more, [on(planned, 0)], today);
    expect(
      many.filter((s) => s.dish.name.startsWith('G')).every((s) => s.points.shares === 0),
    ).toBe(true);

    // Five of twenty-five is a fifth, not more than a fifth: counted again.
    const fifth = [
      ...more.filter((d) => d.name !== 'G5'),
      ...Array.from({ length: 6 }, (_, i) => dish(`More ${i}`, { ingredients: ['1 turnip'] })),
    ];
    const edge = scoreDishes(fifth, [on(planned, 0)], today);
    expect(edge.find((s) => s.dish.name === 'G1')!.points.shares).toBeCloseTo(5 * (2 / 5), 10);
  });

  it('does not count an archived dish among the dishes that use a food', () => {
    const planned = dish('Planned', { ingredients: ['1 leek'] });
    const shares = dish('Shares', { ingredients: ['2 leeks'] });
    const gone = [1, 2].map((i) => dish(`Gone ${i}`, { ingredients: ['1 leek'], archived: true }));
    const scored = scoreDishes([planned, shares, ...gone], [on(planned, 0)], today);
    expect(names(scored)).toEqual(['Shares']);
    expect(scored[0]!.points.shares).toBe(5);
  });
});

describe('which dishes are suggested', () => {
  it('never an archived dish, one on the Plan today or later, or one had in the last seven days', () => {
    const fresh = { added: 0 };
    const ok = dish('Suggested', fresh);
    const archived = dish('Archived', { ...fresh, archived: true });
    const tonight = dish('Tonight', fresh);
    const later = dish('In three weeks', fresh);
    const lastWeek = dish('Seven days ago', { average: 5 });
    const before = dish('Eight days ago', { average: 5, ingredients: ['1 leek'] });
    const planned = dish('Planned with leeks', { ingredients: ['2 leeks'] });
    const scored = scoreDishes(
      [ok, archived, tonight, later, lastWeek, before, planned],
      [on(tonight, 0), on(later, 21), on(lastWeek, -7), on(before, -8), on(planned, 1)],
      today,
    );
    expect(names(scored).sort()).toEqual(['Eight days ago', 'Suggested']);
  });

  it('suggests from a score of 1.0, highest first', () => {
    const planned = dish('Planned', { ingredients: ['1 leek', '2 beets'] });
    // Ten dishes use leeks: 5 × 2/10 is exactly 1.0.
    const onTheLine = dish('On the line', { ingredients: ['1 leek'] });
    const leeks = Array.from({ length: 8 }, (_, i) =>
      dish(`Leek ${i + 2}`, { ingredients: ['1 leek'] }),
    );
    // Fifty-one dishes have a list, so ten is not more than a fifth: leeks are no staple.
    const plain = Array.from({ length: 40 }, (_, i) =>
      dish(`Plain ${i}`, { ingredients: ['1 turnip'] }),
    );
    const high = dish('High', { ingredients: ['1 beet'] });
    // Never had, 23 days: 3 × 0.5^(23/14) is 0.96.
    const under = dish('Just under', { added: 23 });
    const over = dish('Just over', { added: 22 });
    const suggested = suggestDishes(
      [planned, onTheLine, ...leeks, ...plain, high, under, over],
      [on(planned, 0)],
      today,
    );
    expect(names(suggested).slice(0, 2)).toEqual(['High', 'Just over']);
    // The ten on the line after them, and nothing under it.
    expect(names(suggested).slice(2).sort()).toEqual(
      ['On the line', ...leeks.map((d) => d.name)].sort(),
    );
    expect(suggested.every((s) => s.score >= 1 - 1e-9)).toBe(true);
  });

  it('suggests at most 12', () => {
    const many = Array.from({ length: 15 }, (_, i) => dish(`New ${i}`, { added: i }));
    const suggested = suggestDishes(many, [], today);
    expect(suggested).toHaveLength(12);
    expect(names(suggested)[0]).toBe('New 0');
    expect(names(suggested)[11]).toBe('New 11');
  });

  it('with equal scores puts the dish added more recently first, then by name', () => {
    const d = (name: string, createdAt: string): SuggestionCandidate => ({
      ...dish(name, { added: 2 }),
      createdAt,
    });
    const suggested = suggestDishes(
      [
        d('Pear tart', '2026-12-05T10:00:00.000Z'),
        d('apple tart', '2026-12-05T10:00:00.000Z'),
        d('Later the same day', '2026-12-05T19:00:00.000Z'),
      ],
      [],
      today,
    );
    expect(names(suggested)).toEqual(['Later the same day', 'apple tart', 'Pear tart']);
  });

  it('adds the parts up', () => {
    const planned = dish('Planned', { ingredients: ['1 leek'] });
    const d = dish('New, with leeks', { added: 14, ingredients: ['2 leeks'] });
    const [scored] = scoreDishes([planned, d], [on(planned, 3)], today);
    expect(scored!.points).toEqual({ never: 1.5, shares: 5, rested: 0 });
    expect(scored!.score).toBe(6.5);
  });
});

describe('the reason', () => {
  it('is the part that gave the most points', () => {
    const planned = dish('Planned', { ingredients: ['1 leek', '1 fennel bulb'] });
    // Four dishes use leeks, and four fennel, so either shared gives 5 × 2/4, 2.5.
    const also = dish('Also', { ingredients: ['1 leek', '1 fennel bulb'] });
    // Never had 2.7 against it.
    const fresh = dish('Fresh', { added: 2, ingredients: ['1 leek'] });
    // Never had 0.4 against it.
    const older = dish('Older', { added: 40, ingredients: ['1 leek'] });
    // Rested 3 against fennel's 2.5; then rested 0.75 against 2.5.
    const loved = dish('Loved', { average: 5, ingredients: ['1 fennel bulb'] });
    const soSo = dish('So-so', { average: 3.5, ingredients: ['1 fennel bulb'] });
    const scored = scoreDishes(
      [planned, also, fresh, older, loved, soSo],
      [on(planned, 2), on(loved, -60), on(soSo, -60)],
      today,
    );
    const reason = (d: SuggestionCandidate) => scored.find((s) => s.dish === d)!.reason;
    expect(reason(fresh)).toEqual({ part: 'never', addedOn: fresh.addedOn });
    expect(reason(older)).toEqual({ part: 'shares', foods: ['leek'], date: day(2) });
    expect(reason(loved)).toEqual({ part: 'rested', lastHad: day(-60) });
    expect(reason(soSo)).toEqual({ part: 'shares', foods: ['fennel bulb'], date: day(2) });
    for (const s of scored) SuggestionReason.parse(s.reason);
  });

  it('names up to two shared foods, the one fewest dishes use first, and that food’s day', () => {
    const tonight = dish('Tonight', { ingredients: ['1 leek', '1 onion'] });
    const friday = dish('Friday', { ingredients: ['2 beets', '1 leek', '1 bunch chard'] });
    const leeky = dish('Leeky', { ingredients: ['1 leek'] });
    const oniony = dish('Oniony', { ingredients: ['2 onions'] });
    const d = dish('Shares three', {
      ingredients: ['1 onion', '3 leeks', '1 pound beets', '2 bunches chard'],
    });
    const scored = scoreDishes(
      [tonight, friday, leeky, oniony, d],
      [on(tonight, 0), on(friday, 4)],
      today,
    );
    // Beets and chard are used by two dishes each (the list's order decides
    // between them), onions by three and leeks by four.
    expect(scored.find((s) => s.dish === d)!.reason).toEqual({
      part: 'shares',
      foods: ['beets', 'chard'],
      date: day(4),
    });
    // A food on two planned days names the first of them.
    expect(scored.find((s) => s.dish === leeky)!.reason).toEqual({
      part: 'shares',
      foods: ['leek'],
      date: today,
    });
  });
});

describe('the line', () => {
  const text = (reason: SuggestionReason, average: number | null = null) =>
    suggestionLineText(suggestionLine(reason, today, average));

  it('says when a never-had dish was added: in days, then from 14 days in weeks', () => {
    const added = (ago: number) => text({ part: 'never', addedOn: day(-ago) });
    expect(added(0)).toBe('Added today');
    expect(added(1)).toBe('Added yesterday');
    expect(added(3)).toBe('Added 3 days ago');
    expect(added(13)).toBe('Added 13 days ago');
    expect(added(14)).toBe('Added 2 weeks ago');
    expect(added(28)).toBe('Added 4 weeks ago');
  });

  it('names the shared foods and the day of the planned dinner', () => {
    const uses = (foods: string[], offset: number) =>
      text({ part: 'shares', foods, date: day(offset) });
    expect(uses(['fresh basil'], 0)).toBe('Uses fresh basil, like tonight’s dinner');
    expect(uses(['chicken thighs', 'onion'], 2)).toBe(
      'Uses chicken thighs and onion, like Wednesday’s dinner',
    );
    expect(uses(['leeks'], 6)).toBe('Uses leeks, like Sunday’s dinner');
    // A week on is the same weekday as today, so it is named by its date.
    expect(uses(['leeks'], 7)).toBe('Uses leeks, like the dinner on Dec 14');
    expect(uses(['leeks'], 9)).toBe('Uses leeks, like the dinner on Dec 16');
  });

  it('keeps each shared food apart, to be picked out', () => {
    const line = suggestionLine(
      { part: 'shares', foods: ['Parmesan', 'onion'], date: today },
      today,
    );
    expect(line).toEqual({
      average: null,
      words: ['Uses ', { food: 'Parmesan' }, ' and ', { food: 'onion' }, ', like tonight’s dinner'],
    });
  });

  it('gives a liked and rested dish its average and when it was last had', () => {
    const rested = (ago: number, average: number | null) =>
      text({ part: 'rested', lastHad: day(-ago) }, average);
    expect(rested(35, 4.3)).toBe('★ 4.3 · last had 5 weeks ago');
    expect(rested(35, 5)).toBe('★ 5.0 · last had 5 weeks ago');
    expect(rested(35, null)).toBe('Last had 5 weeks ago');
    expect(rested(9, 4)).toBe('★ 4.0 · last had 9 days ago');
    // The average is drawn as a score, apart from the words.
    expect(suggestionLine({ part: 'rested', lastHad: day(-35) }, today, 4.3)).toEqual({
      average: 4.3,
      words: ['last had 5 weeks ago'],
    });
  });

  it('never says the score or "recommended"', () => {
    const lines = [
      text({ part: 'never', addedOn: day(-3) }),
      text({ part: 'shares', foods: ['leeks'], date: day(1) }),
      text({ part: 'rested', lastHad: day(-40) }, 4.6),
    ];
    for (const line of lines) expect(line).not.toMatch(/recommend|score|points/i);
  });
});

describe('the dev dataset (design section 10)', () => {
  // Any day will do: the fixtures are relative to today. A Tuesday here.
  const fixtureDay = '2026-11-10';
  const rows = buildFixtures(fixtureDay);
  const view = createViews(rows, serverPhotoUrls).suggestions(fixtureDay);
  const lines = view.dishes.map(
    (d) =>
      `${d.name}: ${suggestionLineText(suggestionLine(d.reason, fixtureDay, d.stats.average))}`,
  );

  it('suggests seven dishes, with every kind of reason among the six that show', () => {
    // A change to the rules or to the fixtures shows here.
    expect(lines).toEqual([
      'Mac and cheese: Uses cheddar and butter, like Wednesday’s dinner',
      'Shrimp tacos: Uses sour cream, like tonight’s dinner',
      'Lamb kofta: Uses onion, like tonight’s dinner',
      'Lemon pasta: Added yesterday',
      'Miso salmon: Added 4 days ago',
      'Pot roast: ★ 4.6 · last had 5 weeks ago',
      'Red lentil dal: Added 9 days ago',
    ]);
    expect(new Set(view.dishes.slice(0, 6).map((d) => d.reason.part))).toEqual(
      new Set(['never', 'shares', 'rested']),
    );
  });

  it('answers in the contract’s shape, without a score', () => {
    expect(SuggestionsView.parse(view)).toEqual(view);
    expect(JSON.stringify(view)).not.toMatch(/score|points/);
  });

  it('leaves out what is planned, and what was had in the last week', () => {
    const names = view.dishes.map((d) => d.name);
    // On tonight, on Saturday, had yesterday, had five days ago.
    for (const name of [
      'New York cheesecake',
      'Classic risotto',
      'Sheet-pan gnocchi with sausage',
      'Chicken makhani',
    ]) {
      expect(names).not.toContain(name);
    }
    // Shakshuka was on the Plan eight days ago and never rated: had, so not "never had".
    expect(names).not.toContain('Shakshuka');
  });
});
