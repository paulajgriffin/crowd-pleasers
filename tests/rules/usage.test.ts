/**
 * The usage log's contract (design section 5, Usage log): what an event may
 * carry, and the household's date and offset at a moment.
 */
import { describe, expect, it } from 'vitest';
import { todayIn, utcOffsetMinutes } from '../../src/shared/dates';
import { noteKind } from '../../src/shared/rules';
import {
  parseUsageDetail,
  ReportedEvent,
  SuggestionPart,
  USAGE_EVENTS,
  UsageAbout,
  usageEventNames,
  UsageReport,
  UsageScreen,
  type UsageEventName,
} from '../../src/shared/types';

/** A detail each event accepts, with every key it may carry. */
const examples: { [N in UsageEventName]: Record<string, unknown> } = {
  dish_created: { hasLink: true, hasRecipe: false, fromDiscover: false },
  dish_edited: {},
  dish_archived: {},
  dish_restored: {},
  dish_deleted: {},
  dish_photo_set: {},
  dish_photo_removed: {},
  cook_added: {},
  cook_moved: { fromDate: '2026-12-07' },
  cook_reordered: {},
  cook_removed: {},
  feedback_set: { starsChanged: true, commentChanged: false, madeItChanged: false, stars: 4 },
  cook_photo_added: {},
  cook_photo_removed: {},
  day_note_set: { kind: 'leftovers' },
  day_note_moved: { kind: 'out', fromDate: '2026-12-07' },
  day_note_removed: { kind: 'other' },
  person_added: {},
  person_edited: {},
  person_removed: {},
  tag_added: { group: 'ours', starter: false },
  tag_renamed: { group: 'main', starter: true },
  tag_removed: { group: 'kind', starter: true, dishes: 4 },
  new_recipe_hidden: { itemId: 'n-1' },
  new_recipe_shown: { itemId: 'n-1' },
  calendar_link_made: {},
  link_preview: { host: 'smittenkitchen.com', result: 'recipe' },
  change_refused: { method: 'PATCH', route: '/cooks/:id', code: 'conflict', itemId: 'ph-1' },
  screen_opened: {
    withLink: true,
    shelves: {
      'most-loved': 3,
      'try-something-new': 2,
      'bring-it-back': 0,
      'heavy-rotation': 1,
      discover: 8,
    },
    lines: 18,
    ticked: 2,
  },
  app_shown: {},
  person_picked: {},
  dishes_searched: { found: 3 },
  dishes_filtered: { courses: 1, cuisines: 1, methods: 0, tags: 2, diets: 0, found: 5 },
  cook_pressed: { recipes: 3, opened: 1 },
  dish_put_on_day: { control: 'ideas_card', shelf: 'most-loved', suggested: 'shares' },
  discover_opened: { itemId: 'n-1' },
  groceries_days_changed: {},
  groceries_multiplier_changed: { multiplier: 1.5 },
  groceries_line_ticked: { on: true, lines: 18, ticked: 3 },
  groceries_item_added: {},
  groceries_line_moved: {},
  groceries_ticks_cleared: {},
  keep_screen_on_switched: { on: true },
  dish_multiple_changed: { multiple: 2 },
  recipe_link_opened: {},
  setting_switched: { setting: 'food_days', on: false },
};

const TYPED = 'Came out dry, use less flour next time';

describe('what an event may carry', () => {
  it.each(usageEventNames)('%s takes its own detail', (name) => {
    expect(parseUsageDetail(name, examples[name])).toEqual(examples[name]);
  });

  it.each(usageEventNames)('%s refuses a key it does not know', (name) => {
    expect(parseUsageDetail(name, { ...examples[name], words: 1 })).toBeNull();
    expect(parseUsageDetail(name, { ...examples[name], comment: TYPED })).toBeNull();
  });

  it.each(usageEventNames)('%s refuses typed text in place of any value', (name) => {
    for (const key of Object.keys(examples[name])) {
      expect(parseUsageDetail(name, { ...examples[name], [key]: TYPED }), key).toBeNull();
    }
  });

  it('refuses typed text inside the Ideas shelf counts', () => {
    const shelves = examples.screen_opened.shelves as Record<string, unknown>;
    expect(
      parseUsageDetail('screen_opened', { shelves: { ...shelves, discover: TYPED } }),
    ).toBeNull();
    expect(parseUsageDetail('screen_opened', { shelves: { ...shelves, extra: 1 } })).toBeNull();
  });

  it('takes no detail at all as an empty one', () => {
    expect(parseUsageDetail('cook_added', undefined)).toEqual({});
    expect(parseUsageDetail('feedback_set', undefined)).toBeNull();
  });

  it('keeps a link host, and nothing longer than a host', () => {
    const preview = (host: string) => parseUsageDetail('link_preview', { host, result: 'name' });
    expect(preview('cooking.nytimes.com')).not.toBeNull();
    expect(preview('smittenkitchen.com/2010/01/black-bean-soup')).toBeNull();
    expect(preview('black bean soup')).toBeNull();
  });

  it('takes each part of a suggested dish on a dish put on a day, and no other word', () => {
    const put = (suggested: unknown) =>
      parseUsageDetail('dish_put_on_day', { control: 'box_add', suggested });
    for (const part of SuggestionPart.options) {
      expect(put(part)).toEqual({ control: 'box_add', suggested: part });
    }
    expect(put('recommended')).toBeNull();
    expect(put(2.5)).toBeNull();
    // A card that was not a suggested one says nothing.
    expect(parseUsageDetail('dish_put_on_day', { control: 'box_drag' })).toEqual({
      control: 'box_drag',
    });
  });

  it('says for every event who records it', () => {
    for (const name of usageEventNames) {
      expect(['server', 'device']).toContain(USAGE_EVENTS[name].source);
    }
  });
});

describe('what an event is about, and where it came from', () => {
  it('takes ids and a date, and nothing typed', () => {
    expect(
      UsageAbout.safeParse({ dishId: 'd-soup', cookId: 'c-1', planDate: '2026-12-07' }).success,
    ).toBe(true);
    expect(UsageAbout.safeParse({ dishId: 'Black bean soup' }).success).toBe(false);
    expect(UsageAbout.safeParse({ planDate: 'next Tuesday' }).success).toBe(false);
    expect(UsageAbout.safeParse({ dishId: 'd-soup', name: 'Soup' }).success).toBe(false);
  });

  it("a screen is a route's pattern, never an address", () => {
    for (const ok of ['/', '/ideas', '/dishes/:id', '/days/:date/rate', '/dishes/:id/edit', '/*']) {
      expect(UsageScreen.safeParse(ok).success, ok).toBe(true);
    }
    for (const bad of [
      '/dishes/3f2c1a9e-8f0b-4d1e-9c57-0a1b2c3d4e5f',
      '/days/2026-12-07/rate',
      '/dishes?q=soup',
      'ideas',
      '/dishes/black bean soup',
      '',
    ]) {
      expect(UsageScreen.safeParse(bad).success, bad).toBe(false);
    }
  });

  it('a reported event is a device event with a known shape', () => {
    const event = { name: 'screen_opened', agoMs: 1200, about: { dishId: 'd-soup' }, detail: {} };
    expect(ReportedEvent.safeParse(event).success).toBe(true);
    // A change is the server's to record, never the page's.
    expect(ReportedEvent.safeParse({ ...event, name: 'feedback_set' }).success).toBe(false);
    expect(ReportedEvent.safeParse({ ...event, name: 'made_up' }).success).toBe(false);
    expect(ReportedEvent.safeParse({ ...event, note: TYPED }).success).toBe(false);
    expect(ReportedEvent.safeParse({ ...event, agoMs: 'a while' }).success).toBe(false);
    expect(ReportedEvent.safeParse({ ...event, actionId: TYPED }).success).toBe(false);
  });

  it('a report holds at most 50 events', () => {
    const events = (n: number) => Array.from({ length: n }, () => ({}));
    expect(UsageReport.safeParse({ appVersion: 'a1b2c3d', events: events(50) }).success).toBe(true);
    expect(UsageReport.safeParse({ appVersion: 'a1b2c3d', events: events(51) }).success).toBe(
      false,
    );
    expect(UsageReport.safeParse({ appVersion: 'not a build', events: [] }).success).toBe(false);
  });
});

describe("a day note's kind (design 6.1), recorded in place of its words", () => {
  it('reads the three kinds', () => {
    expect(noteKind('Leftovers: Lasagna')).toBe('leftovers');
    expect(noteKind('Dining out: Thai place')).toBe('out');
    expect(noteKind('Out: Thai place')).toBe('out');
    expect(noteKind('Grandma visiting')).toBe('other');
  });
});

describe("the household's date and offset at a moment", () => {
  const LA = 'America/Los_Angeles';
  const at = (iso: string) => new Date(iso);

  it('either side of midnight', () => {
    // 23:59:59 and 00:00:00 Pacific standard time.
    expect(todayIn(LA, at('2026-12-08T07:59:59.999Z'))).toBe('2026-12-07');
    expect(todayIn(LA, at('2026-12-08T08:00:00.000Z'))).toBe('2026-12-08');
    expect(utcOffsetMinutes(LA, at('2026-12-08T07:59:59.999Z'))).toBe(-480);
    expect(utcOffsetMinutes(LA, at('2026-12-08T08:00:00.000Z'))).toBe(-480);
  });

  it('a dinner rated in the evening is on its own day, though UTC is already tomorrow', () => {
    const evening = at('2026-12-08T03:30:00.000Z'); // 19:30 on the 7th
    expect(todayIn(LA, evening)).toBe('2026-12-07');
    expect(evening.toISOString().slice(0, 10)).toBe('2026-12-08');
  });

  it('either side of the clocks going back', () => {
    // 2026-11-01: 01:59:59 PDT is followed by 01:00:00 PST.
    expect(utcOffsetMinutes(LA, at('2026-11-01T08:59:59.999Z'))).toBe(-420);
    expect(utcOffsetMinutes(LA, at('2026-11-01T09:00:00.000Z'))).toBe(-480);
    expect(todayIn(LA, at('2026-11-01T08:59:59.999Z'))).toBe('2026-11-01');
    expect(todayIn(LA, at('2026-11-01T09:00:00.000Z'))).toBe('2026-11-01');
  });

  it('either side of the clocks going forward', () => {
    // 2026-03-08: 01:59:59 PST is followed by 03:00:00 PDT.
    expect(utcOffsetMinutes(LA, at('2026-03-08T09:59:59.999Z'))).toBe(-480);
    expect(utcOffsetMinutes(LA, at('2026-03-08T10:00:00.000Z'))).toBe(-420);
  });

  it('east of UTC, and offsets that are not whole hours', () => {
    expect(utcOffsetMinutes('Europe/Berlin', at('2026-07-01T12:00:00.000Z'))).toBe(120);
    expect(utcOffsetMinutes('Asia/Kolkata', at('2026-07-01T12:00:00.000Z'))).toBe(330);
    expect(utcOffsetMinutes('UTC', at('2026-07-01T12:00:00.000Z'))).toBe(0);
  });

  it('local time is the moment plus the offset', () => {
    const moment = at('2026-12-08T03:30:00.000Z');
    const local = new Date(moment.getTime() + utcOffsetMinutes(LA, moment) * 60_000);
    expect(local.toISOString()).toBe('2026-12-07T19:30:00.000Z');
  });
});
