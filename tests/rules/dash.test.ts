/**
 * The usage dashboards (design 6.13): each of the four parts, built from
 * made-up events and rows.
 */
import { describe, expect, it } from 'vitest';
import {
  buildDash,
  dashFrom,
  DashView,
  type DashEvent,
  type DashRows,
} from '../../src/shared/dash';

const TODAY = '2026-12-09'; // a Wednesday
const MIN = 60_000_000; // microseconds
const T0 = Date.UTC(2026, 11, 1) * 1000;

let n = 0;
function ev(name: string, over: Partial<DashEvent> = {}): DashEvent {
  n++;
  return {
    name,
    source: 'server',
    eventTime: T0 + n * MIN,
    eventDtLocal: TODAY,
    actionId: null,
    deviceId: null,
    personId: null,
    layout: null,
    screen: null,
    dishId: null,
    cookId: null,
    planDtLocal: null,
    subjectPersonId: null,
    detail: {},
    ...over,
  };
}

const rows: DashRows = {
  people: [
    { id: 'p-a', name: 'Ann' },
    { id: 'p-b', name: 'Ben' },
  ],
  cooks: [
    { id: 'c1', date: '2026-12-07' },
    { id: 'c2', date: '2026-12-07' },
    { id: 'c3', date: '2026-12-08' },
    { id: 'c4', date: '2026-12-09' }, // today: not counted
    { id: 'c5', date: '2026-11-01' }, // outside 30 days and the lookback
  ],
  feedback: [
    { cookId: 'c1', personId: 'p-a', stars: 4 },
    { cookId: 'c1', personId: 'p-b', stars: null },
    { cookId: 'c2', personId: 'p-b', stars: 5 },
  ],
};

const count = (t: { key: string; count: number }[], key: string) =>
  t.find((x) => x.key === key)?.count;

describe('the period', () => {
  it('starts n-1 days back, or not at all', () => {
    expect(dashFrom('7', TODAY)).toBe('2026-12-03');
    expect(dashFrom('all', TODAY)).toBeNull();
  });

  it('counts only events in it, and the view fits its contract', () => {
    const v = buildDash(
      [ev('app_shown', { eventDtLocal: '2026-12-01' }), ev('app_shown')],
      rows,
      TODAY,
      '7',
    );
    expect(v.eventCount).toBe(1);
    expect(v.logSince).toBe('2026-12-01');
    expect(() => DashView.parse(v)).not.toThrow();
  });
});

describe('rating tonight', () => {
  it('counts dinners and stars per week from the rows, past days only', () => {
    const v = buildDash([], rows, TODAY, '7');
    const week = v.rating.weeks.find((w) => w.weekStart === '2026-12-07')!;
    expect(week).toEqual({
      weekStart: '2026-12-07',
      dinners: 3,
      rated: 2,
      byPerson: { 'p-a': 1, 'p-b': 1 },
    });
  });

  it('lists recent days with dinners and no stars', () => {
    expect(buildDash([], rows, TODAY, '30').rating.unrated).toEqual([
      { date: '2026-12-08', dinners: 1 },
    ]);
  });

  it('times the first stars on each row only', () => {
    const v = buildDash(
      [
        ev('feedback_set', {
          cookId: 'c1',
          subjectPersonId: 'p-a',
          planDtLocal: '2026-12-07',
          eventDtLocal: '2026-12-07',
          detail: { stars: 4 },
        }),
        ev('feedback_set', {
          cookId: 'c1',
          subjectPersonId: 'p-a',
          planDtLocal: '2026-12-07',
          eventDtLocal: '2026-12-09',
          detail: { stars: 5 },
        }),
        ev('feedback_set', {
          cookId: 'c2',
          subjectPersonId: 'p-b',
          planDtLocal: '2026-12-07',
          eventDtLocal: '2026-12-08',
          detail: { stars: 5 },
        }),
        ev('feedback_set', {
          cookId: 'c3',
          subjectPersonId: 'p-b',
          planDtLocal: '2026-12-01',
          eventDtLocal: '2026-12-09',
          detail: { stars: 2 },
        }),
        ev('feedback_set', {
          cookId: 'c3',
          subjectPersonId: 'p-a',
          planDtLocal: '2026-12-01',
          eventDtLocal: '2026-12-09',
          detail: { stars: null },
        }),
      ],
      rows,
      TODAY,
      '30',
    );
    expect(v.rating.lag).toEqual([
      { key: '0', count: 1 },
      { key: '1', count: 1 },
      { key: '2-6', count: 0 },
      { key: '7+', count: 1 },
    ]);
  });

  it('counts who entered whose, and the layout', () => {
    const v = buildDash(
      [
        ev('feedback_set', { personId: 'p-a', subjectPersonId: 'p-b', layout: 'phone' }),
        ev('feedback_set', { personId: 'p-a', subjectPersonId: 'p-b', layout: 'phone' }),
        ev('feedback_set', { personId: null, subjectPersonId: 'p-a' }),
      ],
      rows,
      TODAY,
      '30',
    );
    expect(v.rating.enteredBy).toEqual([
      { by: 'p-a', whose: 'p-b', count: 2 },
      { by: null, whose: 'p-a', count: 1 },
    ]);
    expect(v.rating.layout).toEqual([
      { key: 'phone', count: 2 },
      { key: 'desktop', count: 0 },
      { key: 'none', count: 1 },
    ]);
  });

  it('times a sitting from the sheet opening to the last stars on that device', () => {
    const open = ev('screen_opened', {
      source: 'device',
      screen: '/days/:date/rate',
      deviceId: 'd1',
    });
    const v = buildDash(
      [
        open,
        ev('feedback_set', { deviceId: 'd1', eventTime: open.eventTime + 2 * MIN }),
        ev('feedback_set', { deviceId: 'd2', eventTime: open.eventTime + 3 * MIN }),
        ev('feedback_set', { deviceId: 'd1', eventTime: open.eventTime + 4 * MIN }),
        ev('feedback_set', { deviceId: 'd1', eventTime: open.eventTime + 45 * MIN }),
        ev('screen_opened', { source: 'device', screen: '/days/:date/rate', deviceId: 'd3' }),
      ],
      rows,
      TODAY,
      '30',
    );
    expect(v.rating.sittings).toEqual({ count: 1, medianMinutes: 4 });
  });
});

describe('planning', () => {
  it('joins each added dish to the control that put it there', () => {
    const v = buildDash(
      [
        ev('dish_put_on_day', {
          actionId: 'a1',
          detail: { control: 'box_add', suggested: 'shares' },
        }),
        ev('cook_added', { actionId: 'a1', eventDtLocal: '2026-12-08', planDtLocal: '2026-12-10' }),
        ev('dish_put_on_day', {
          actionId: 'a2',
          detail: { control: 'ideas_card', shelf: 'most-loved' },
        }),
        ev('cook_added', { actionId: 'a2', planDtLocal: TODAY }),
        ev('cook_added', { screen: '/dishes/:id', planDtLocal: '2026-12-01' }),
        ev('cook_moved'),
        ev('cook_removed'),
      ],
      rows,
      TODAY,
      '30',
    );
    expect(v.planning.added).toBe(3);
    expect(count(v.planning.sources, 'box_add')).toBe(1);
    expect(count(v.planning.sources, 'ideas_card:most-loved')).toBe(1);
    expect(count(v.planning.sources, 'not_reported:/dishes/:id')).toBe(1);
    expect(count(v.planning.suggested, 'shares')).toBe(1);
    expect(count(v.planning.lead, '1-2')).toBe(1);
    expect(count(v.planning.lead, '0')).toBe(1);
    expect(count(v.planning.lead, 'past')).toBe(1);
    expect(v.planning.changes).toEqual({ added: 3, moved: 1, reordered: 0, removed: 1 });
  });
});

describe('getting recipes in', () => {
  it('sorts new dishes by how they came, and link previews by site', () => {
    const v = buildDash(
      [
        ev('dish_created', { detail: { hasLink: true, hasRecipe: true, fromDiscover: true } }),
        ev('dish_created', { detail: { hasLink: true, hasRecipe: true, fromDiscover: false } }),
        ev('dish_created', { detail: { hasLink: true, hasRecipe: false, fromDiscover: false } }),
        ev('dish_created', { detail: { hasLink: false, hasRecipe: false, fromDiscover: false } }),
        ev('screen_opened', { screen: '/dishes/new', detail: { withLink: true } }),
        ev('screen_opened', { screen: '/dishes/new', detail: { withLink: true, fromPage: true } }),
        ev('screen_opened', { screen: '/dishes/new', detail: {} }),
        ev('link_preview', { detail: { host: 'a.com', result: 'recipe' } }),
        ev('link_preview', { detail: { host: 'a.com', result: 'nothing' } }),
        ev('link_preview', { detail: { host: 'b.com', result: 'name' } }),
      ],
      rows,
      TODAY,
      '30',
    );
    expect(v.recipes.created.map((t) => t.count)).toEqual([1, 1, 1, 1]);
    expect(v.recipes.shareSheetOpens).toBe(1);
    expect(v.recipes.bookmarkOpens).toBe(1);
    expect(v.recipes.previews).toEqual({ total: 3, recipe: 1, name: 1, nothing: 1 });
    expect(v.recipes.byHost[0]).toEqual({
      host: 'a.com',
      total: 2,
      recipe: 1,
      name: 0,
      nothing: 1,
    });
  });
});

describe('friction', () => {
  it('groups refusals, empty searches and short cook presses', () => {
    const refused = { method: 'POST', route: '/api/cooks/:id/move', code: 'conflict' };
    const v = buildDash(
      [
        ev('change_refused', { detail: refused }),
        ev('change_refused', { detail: refused }),
        ev('dishes_searched', { screen: '/', detail: { found: 0 } }),
        ev('dishes_searched', { screen: '/', detail: { found: 3 } }),
        ev('cook_pressed', { detail: { recipes: 3, opened: 1 } }),
        ev('cook_pressed', { detail: { recipes: 2, opened: 2 } }),
      ],
      rows,
      TODAY,
      '30',
    );
    expect(v.friction.refused).toEqual([{ ...refused, count: 2 }]);
    expect(v.friction.searches).toEqual([{ screen: '/', total: 2, empty: 1 }]);
    expect(v.friction.cookPresses).toEqual({ total: 2, short: 1 });
  });
});
