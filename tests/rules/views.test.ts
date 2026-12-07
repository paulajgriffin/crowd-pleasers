import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import { buildFixtures } from '../../src/shared/fixtures';
import {
  CookSummary,
  DaySheet,
  DishDetail,
  DishListItem,
  IdeasView,
  PlanView,
} from '../../src/shared/types';
import { createViews, serverPhotoUrls } from '../../src/shared/views';

const today = '2026-11-10';
const rows = buildFixtures(today);
const views = createViews(rows, serverPhotoUrls);

describe('fixtures through the views', () => {
  it('every view validates against the contract', () => {
    PlanView.parse(views.plan(addDays(today, -14), addDays(today, 6), today));
    DaySheet.parse(views.daySheet(today, today));
    for (const d of rows.dishes) DishDetail.parse(views.dishDetail(d.id));
    for (const c of rows.cooks) CookSummary.parse(views.cookSummary(c.id));
    DishListItem.array().parse(views.dishList({}));
    IdeasView.parse(views.ideas(today));
  });

  it('the plan lists every date in range, empty days included, cooks in added order', () => {
    const plan = views.plan(today, addDays(today, 6), today);
    expect(plan.days.map((d) => d.date)).toHaveLength(7);
    expect(plan.days[0]!.cooks.map((c) => c.dish.name)).toEqual([
      'Black bean soup with toasted cumin seed crema',
      'Burst tomato galette with corn and zucchini',
      'New York cheesecake',
    ]);
    expect(plan.days[2]!.cooks).toEqual([]);
  });

  it('a planned dish that was never made has no activity and does not count', () => {
    const shakshuka = views.cookCard('c-07')!;
    expect(shakshuka.stats.hasActivity).toBe(false);
    const detail = views.dishDetail('d-shakshuka')!;
    expect(detail.stats.timesCooked).toBe(0);
    expect(detail.history).toEqual([]);
    expect(detail.canDelete).toBe(true);
  });

  it('a split verdict shows in per-person averages', () => {
    const tacos = views.dishDetail('d-tacos')!;
    expect(tacos.stats.average).toBe(4);
    expect(tacos.perPerson.map((p) => [p.person.name, p.average])).toEqual([
      ['Penny', 5],
      ['Theo', 5],
      ['Hana', 2],
    ]);
  });

  it('dish stats count cooks, average every rating, and find the last cooked date', () => {
    const risotto = views.dishDetail('d-risotto')!;
    expect(risotto.stats).toEqual({
      average: 4.3, // 4,5,3,5,5,4
      ratingCount: 6,
      timesCooked: 2,
      lastCooked: addDays(today, -4),
    });
    expect(risotto.history.map((h) => h.date)).toEqual([addDays(today, -4), addDays(today, -13)]);
    expect(risotto.canDelete).toBe(false);
    // Future planned risotto (c-20) is not in history.
    expect(risotto.history.some((h) => h.id === 'c-20')).toBe(false);
  });

  it('cover falls back from dish photo to latest cook photo to none', () => {
    expect(views.dishDetail('d-soup')!.cover?.id).toBe('ph-d-soup');
    expect(views.dishDetail('d-risotto')!.cover?.id).toBe('ph-c-11-0');
    expect(views.dishDetail('d-galette')!.cover).toBeNull();
  });

  it('the day sheet lists every household member and only existing feedback', () => {
    const sheet = views.daySheet(today, today);
    expect(sheet.people.map((p) => p.name)).toEqual(['Penny', 'Theo', 'Hana']);
    expect(sheet.cooks).toHaveLength(3);
    expect(sheet.cooks[0]!.feedback).toEqual([
      { personId: 'p-theo', stars: 5, comment: '', madeIt: false },
    ]);
  });

  it('cook summary lists feedback in household order with photos', () => {
    const s = views.cookSummary('c-05')!;
    expect(s.feedback.map((f) => f.person.name)).toEqual(['Penny', 'Theo', 'Hana']);
    expect(s.stats.madeBy.map((p) => p.name)).toEqual(['Penny']);
    expect(s.photos).toHaveLength(1);
  });

  it('dish search ranks prefix matches first, then most recently cooked', () => {
    const names = views.dishList({ q: 'chi' }).map((d) => d.name);
    expect(names).toEqual([
      'Chicken tikka masala', // starts with "chi"
      'Sheet-pan gnocchi with sausage', // cooked yesterday
      'Grilled chicken thighs', // 3 days ago
      'Burst tomato galette with corn and zucchini', // 7 days ago (tonight's has no feedback yet)
    ]);
    const byName = views.dishList({}).map((d) => d.name);
    expect(byName[0]).toBe('Black bean soup with toasted cumin seed crema');
    // Newest first: Lemon pasta was added last in the fixtures, Black bean soup first.
    const byAdded = views.dishList({ sort: 'added' }).map((d) => d.name);
    expect(byAdded[0]).toBe('Lemon pasta');
    expect(byAdded.at(-1)).toBe('Black bean soup with toasted cumin seed crema');
    expect(views.dishList({ sort: 'added' })[0]).not.toHaveProperty('createdAt');
    const byAverage = views.dishList({ sort: 'average' });
    expect(byAverage[0]!.name).toBe('Ravioli');
    expect(byAverage.at(-1)!.stats.average).toBeNull();
  });
});

describe('the Ideas view on the fixtures (design 6.9)', () => {
  it('fills every shelf, in order, leaving off planned dishes', () => {
    const ideas = views.ideas(today);
    expect(ideas.today).toBe(today);
    const shelves = Object.fromEntries(
      ideas.shelves.map((s) => [s.key, s.dishes.map((d) => d.name)]),
    );
    expect(ideas.shelves.map((s) => s.key)).toEqual([
      'most-loved',
      'try-something-new',
      'bring-it-back',
      'heavy-rotation',
    ]);
    // Ravioli (5.0) and Burgers are planned this week, so they are not offered.
    expect(shelves['most-loved']).toEqual(['Pot roast', 'Fish tacos']);
    // Shakshuka and Lemon pasta have no recipe, link or cookbook.
    expect(shelves['try-something-new']).toEqual(['Miso salmon', 'Red lentil dal']);
    expect(shelves['bring-it-back']).toEqual(['Lamb kofta', 'Pot roast']);
    expect(shelves['heavy-rotation']).toEqual(['Pot roast', 'Mac and cheese']);
    const potRoast = ideas.shelves[0]!.dishes[0]!;
    expect(potRoast.stats).toEqual({
      average: 4.6,
      ratingCount: 12,
      timesCooked: 4,
      lastCooked: addDays(today, -38),
    });
  });
});
