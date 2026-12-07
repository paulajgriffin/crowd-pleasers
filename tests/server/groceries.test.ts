/** GET /api/groceries (design 6.11): the next 14 days' dishes, for the grocery list. */
import { afterEach, describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import { buildFixtures } from '../../src/shared/fixtures';
import { recipeFromText } from '../../src/shared/recipe';
import { GroceriesView } from '../../src/shared/types';
import { createViews, serverPhotoUrls } from '../../src/shared/views';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

describe('GET /api/groceries', () => {
  it('returns the next 14 days, today first, matching the fake on the seeded data', async () => {
    t = await createTestServer({ seed: true });
    const res = await t.api('GET', '/groceries');
    expect(res.status).toBe(200);
    const view = GroceriesView.parse(res.body);
    expect(view.today).toBe(t.today);
    expect(view.days.map((d) => d.date)).toEqual(
      Array.from({ length: 14 }, (_, i) => addDays(t.today, i)),
    );
    const fixtures = buildFixtures(t.today, { timezone: t.household.timezone });
    const fake = createViews(
      { ...fixtures, household: t.household, photos: [], sites: [] },
      serverPhotoUrls,
    );
    expect(view).toEqual(fake.groceries(t.today));
  });

  it("gives each dish its ingredient lines, yield and where the recipe is, in the day's order", async () => {
    t = await createTestServer();
    const soup = t.make.dish({
      name: 'Soup',
      linkUrl: 'https://example.com/soup',
      recipe: recipeFromText('Serves 4\n\nIngredients\n- 1 onion\n- 2 cups stock'),
    });
    const book = t.make.dish({
      name: 'Book dish',
      cookbookTitle: 'Salt Fat Acid Heat',
      cookbookPage: '142',
    });
    const tomorrow = addDays(t.today, 1);
    t.make.cook({ dishId: soup.id, date: tomorrow });
    t.make.cook({ dishId: book.id, date: tomorrow });
    // Before today and after the 14 days: not included.
    t.make.cook({ dishId: soup.id, date: addDays(t.today, -1) });
    t.make.cook({ dishId: soup.id, date: addDays(t.today, 14) });

    const view = GroceriesView.parse((await t.api('GET', '/groceries')).body);
    expect(view.days.flatMap((d) => d.dishes)).toHaveLength(2);
    const day = view.days[1]!;
    expect(day.date).toBe(tomorrow);
    expect(day.dishes.map((d) => [d.dish.name, d.recipeYield, d.ingredients])).toEqual([
      ['Soup', 'Serves 4', ['1 onion', '2 cups stock']],
      ['Book dish', null, []],
    ]);
    expect(day.dishes[1]).toMatchObject({
      cookbookTitle: 'Salt Fat Acid Heat',
      cookbookPage: '142',
    });
    expect(day.dishes[0]!.linkUrl).toBe('https://example.com/soup');
  });

  it("includes each day's note", async () => {
    t = await createTestServer();
    await t.api('PUT', `/days/${addDays(t.today, 2)}/note`, { text: 'Dining out: Thai place' });
    const view = GroceriesView.parse((await t.api('GET', '/groceries')).body);
    expect(view.days[2]!.note).toBe('Dining out: Thai place');
    expect(view.days[0]!.note).toBeNull();
  });
});
