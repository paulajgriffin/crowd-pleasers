/** GET /api/ideas (design 6.9): the shelves, built by the shared view. */
import { afterEach, describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import { buildFixtures } from '../../src/shared/fixtures';
import { IdeasView } from '../../src/shared/types';
import { createViews, serverPhotoUrls } from '../../src/shared/views';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

const shelf = (view: IdeasView, key: string) =>
  view.shelves.find((s) => s.key === key)!.dishes.map((d) => d.name);

describe('GET /api/ideas', () => {
  it('returns every shelf in order, matching the fake on the seeded data', async () => {
    t = await createTestServer({ seed: true });
    const res = await t.api('GET', '/ideas');
    expect(res.status).toBe(200);
    const view = IdeasView.parse(res.body);
    expect(view.today).toBe(t.today);
    expect(view.shelves.map((s) => s.key)).toEqual([
      'most-loved',
      'try-something-new',
      'bring-it-back',
      'heavy-rotation',
    ]);
    // The seed in tests skips photo files, so compare against fixtures without photos.
    const fixtures = buildFixtures(t.today, { timezone: t.household.timezone });
    const fake = createViews(
      { ...fixtures, household: t.household, photos: [], sites: [] },
      serverPhotoUrls,
    );
    expect(view).toEqual(fake.ideas(t.today));
  });

  it('includes empty shelves on an empty household', async () => {
    t = await createTestServer();
    const view = IdeasView.parse((await t.api('GET', '/ideas')).body);
    expect(view.shelves.every((s) => s.dishes.length === 0)).toBe(true);
    expect(view.shelves).toHaveLength(4);
  });

  it('leaves off a dish planned for today or later, and one had and never rated is not new', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const link = 'https://example.com/recipe';
    t.make.dish({ name: 'New', linkUrl: link });
    const unrated = t.make.dish({ name: 'Unrated', linkUrl: link });
    t.make.cook({ dishId: unrated.id, date: addDays(t.today, -3) }); // no feedback: still cooked
    const tomorrow = t.make.dish({ name: 'Tomorrow', linkUrl: link });
    t.make.cook({ dishId: tomorrow.id, date: addDays(t.today, 1) });
    const tonight = t.make.dish({ name: 'Tonight', linkUrl: link });
    const c = t.make.cook({ dishId: tonight.id, date: t.today });
    t.make.feedback({ cookId: c.id, personId: p.id, stars: 5 });

    const view = IdeasView.parse((await t.api('GET', '/ideas')).body);
    expect(shelf(view, 'try-something-new')).toEqual(['New']);
    expect(view.shelves.flatMap((s) => s.dishes.map((d) => d.name))).toEqual(['New']);
  });
});
