/** GET /api/suggestions (design section 5, Suggestions): built by the shared view. */
import { afterEach, describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import { buildFixtures } from '../../src/shared/fixtures';
import { recipeFromText } from '../../src/shared/recipe';
import { SuggestionsView } from '../../src/shared/types';
import { createViews, serverPhotoUrls } from '../../src/shared/views';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

const get = async () => {
  const res = await t.api('GET', '/suggestions');
  expect(res.status).toBe(200);
  return SuggestionsView.parse(res.body);
};
const names = (view: SuggestionsView) => view.dishes.map((d) => d.name);
/** A moment on a day before the test's today, in the household's morning. */
const addedOn = (offset: number) => `${addDays(t.today, offset)}T18:00:00.000Z`;
const list = (...ingredients: string[]) =>
  recipeFromText(`Ingredients\n${ingredients.map((i) => `- ${i}`).join('\n')}`);

describe('GET /api/suggestions', () => {
  it('answers in the contract’s shape, matching the fake on the seeded data', async () => {
    t = await createTestServer({ seed: true });
    const res = await t.api('GET', '/suggestions');
    expect(res.status).toBe(200);
    // Strict: nothing but the contract's keys, so no score.
    const view = SuggestionsView.parse(res.body);
    expect(res.body).toEqual(view);
    expect(view.today).toBe(t.today);
    expect(names(view)).toEqual([
      'Lemon pasta',
      'Miso salmon',
      'Mac and cheese',
      'Lamb kofta',
      'Pot roast',
      'Shrimp tacos',
      'Red lentil dal',
    ]);
    expect(JSON.stringify(res.body)).not.toMatch(/score|points/);
    // The seed in tests skips photo files, so compare against fixtures without photos.
    const fixtures = buildFixtures(t.today, { timezone: t.household.timezone });
    const fake = createViews(
      { ...fixtures, household: t.household, photos: [], sites: [] },
      serverPhotoUrls,
    );
    expect(view).toEqual(fake.suggestions(t.today));
  });

  it('is empty on an empty household', async () => {
    t = await createTestServer();
    expect(await get()).toEqual({ today: t.today, dishes: [] });
  });

  it('gives each kind of reason as facts', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const fresh = t.make.dish({ name: 'Fresh', createdAt: addedOn(-3) });
    const planned = t.make.dish({ name: 'Planned', recipe: list('2 leeks', '1 cup rice') });
    t.make.cook({ dishId: planned.id, date: addDays(t.today, 2) });
    const shares = t.make.dish({ name: 'Shares', recipe: list('3 leeks, sliced') });
    const rested = t.make.dish({ name: 'Rested' });
    const c = t.make.cook({ dishId: rested.id, date: addDays(t.today, -40) });
    t.make.feedback({ cookId: c.id, personId: p.id, stars: 5 });

    const view = await get();
    const reason = (id: string) => view.dishes.find((d) => d.id === id)?.reason;
    expect(reason(fresh.id)).toEqual({ part: 'never', addedOn: addDays(t.today, -3) });
    expect(reason(shares.id)).toEqual({
      part: 'shares',
      foods: ['leeks'],
      date: addDays(t.today, 2),
    });
    expect(reason(rested.id)).toEqual({ part: 'rested', lastHad: addDays(t.today, -40) });
    expect(view.dishes.find((d) => d.id === rested.id)!.stats).toMatchObject({
      average: 5,
      timesCooked: 1,
    });
    expect(names(view)).not.toContain('Planned');
  });

  it('leaves out a planned dish, an archived dish and one had this week', async () => {
    t = await createTestServer();
    const recent = { createdAt: addedOn(-1) };
    t.make.dish({ name: 'Suggested', ...recent });
    const tonight = t.make.dish({ name: 'Tonight', ...recent });
    t.make.cook({ dishId: tonight.id, date: t.today });
    const nextMonth = t.make.dish({ name: 'Next month', ...recent });
    t.make.cook({ dishId: nextMonth.id, date: addDays(t.today, 30) });
    t.make.dish({ name: 'Archived', ...recent, archivedAt: addedOn(0) });
    // On the Plan four days ago and never rated: had this week all the same.
    const thisWeek = t.make.dish({ name: 'Had this week', ...recent });
    t.make.cook({ dishId: thisWeek.id, date: addDays(t.today, -4) });

    expect(names(await get())).toEqual(['Suggested']);
  });

  it('follows the plan: a dish put on a day is no longer suggested, and comes back when taken off', async () => {
    t = await createTestServer();
    const dish = t.make.dish({ name: 'New idea', createdAt: addedOn(-2) });
    expect(names(await get())).toEqual(['New idea']);

    const added = await t.api<{ id: string }>('POST', '/cooks', {
      dishId: dish.id,
      date: addDays(t.today, 3),
    });
    expect(added.status).toBeLessThan(300);
    expect(names(await get())).toEqual([]);

    await t.api('DELETE', `/cooks/${added.body.id}`);
    expect(names(await get())).toEqual(['New idea']);
  });

  it('suggests at most 12', async () => {
    t = await createTestServer();
    for (let i = 0; i < 15; i++) t.make.dish({ name: `Idea ${i}`, createdAt: addedOn(-1) });
    expect((await get()).dishes).toHaveLength(12);
  });
});
