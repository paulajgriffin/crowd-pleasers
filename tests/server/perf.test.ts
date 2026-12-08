/**
 * Size check (implementation plan, Phase 3): with about 1,000 dishes, 3,000
 * cooks, three raters and some photos (design section 5's expected scale),
 * the screens' requests still answer quickly. Every response is built from
 * all of the household's rows, so this is the test that would catch it if
 * that stopped being cheap.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import { normalizeDishName } from '../../src/shared/rules';
import { createTestServer, type TestServer } from '../helpers/server';

const DISHES = 1000;
const COOKS = 3000;
/** Generous budget per request; a laptop answers well under it. */
const BUDGET_MS = 300;

let t: TestServer;
let raterId = '';

beforeAll(async () => {
  t = await createTestServer();
  const hid = t.household.id;
  const sqlite = t.db.$client;
  const stamp = '2026-01-01T00:00:00.000Z';
  const people = ['Penny', 'Theo', 'Hana'].map((name, i) =>
    t.make.person({ name, createdAt: `2026-01-0${i + 1}T00:00:00.000Z` }),
  );

  const insertDish = sqlite.prepare(
    `INSERT INTO dish (id, household_id, name, name_key, recipe, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  // Every third dish has an ingredient list of a dozen lines, which the
  // suggested dishes read on each request (design section 5, Suggestions).
  const FRESH = ['onion', 'leeks', 'chicken thighs', 'sour cream', 'cheddar', 'fennel', 'beets'];
  const recipeFor = (d: number) =>
    d % 3 === 0
      ? JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Recipe',
          recipeYield: 'Serves 4',
          recipeIngredient: [
            `${1 + (d % 4)} ${FRESH[d % FRESH.length]}, chopped`,
            `1 pound ${FRESH[(d + 3) % FRESH.length]}`,
            `2 cups food${d % 40}`,
            '2 tablespoons olive oil',
            '1 (14-ounce) can crushed tomatoes',
            '3 cloves garlic, minced',
            '1/2 cup/120 ml dry white wine',
            '1 1/2 cups arborio rice',
            '1 teaspoon cumin seeds',
            'Kosher salt and black pepper',
            '2 tablespoons unsalted butter, plus more for the pan',
            'Finely grated zest of 1 lemon (about 1 tablespoon)',
          ],
        })
      : null;
  const insertCook = sqlite.prepare(
    `INSERT INTO cook (id, household_id, dish_id, date, created_at) VALUES (?, ?, ?, ?, ?)`,
  );
  const insertFeedback = sqlite.prepare(
    `INSERT INTO feedback (cook_id, person_id, stars, comment, made_it, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const insertPhoto = sqlite.prepare(
    `INSERT INTO photo (id, household_id, cook_id, dish_id, created_at) VALUES (?, ?, ?, NULL, ?)`,
  );

  sqlite.transaction(() => {
    for (let d = 0; d < DISHES; d++) {
      const name = `Dish ${d} ${d % 7 === 0 ? 'chicken' : d % 5 === 0 ? 'pasta' : 'stew'}`;
      insertDish.run(`d${d}`, hid, name, normalizeDishName(name), recipeFor(d), stamp, stamp);
    }
    // Cooks spread over about three years up to a week ahead; no dish twice a day.
    for (let c = 0; c < COOKS; c++) {
      const dishIndex = (c * 7919) % DISHES;
      const date = addDays(t.today, 7 - Math.floor(c / 3));
      insertCook.run(`c${c}`, hid, `d${dishIndex}`, date, stamp);
      if (date > t.today) continue; // planned only
      people.forEach((p, i) => {
        if ((c + i) % 4 === 0) return; // not everyone rates everything
        const stars = 1 + ((c * 3 + i * 5) % 5);
        const comment = (c + i) % 6 === 0 ? 'Needed more salt' : '';
        insertFeedback.run(`c${c}`, p.id, stars, comment, i === 0 ? 1 : 0, stamp);
      });
      if (c % 6 === 0) insertPhoto.run(`ph${c}`, hid, `c${c}`, stamp);
    }
  })();
  raterId = people[0]!.id;
}, 60_000);

afterAll(() => t.cleanup());

async function timed(method: string, path: string, body?: unknown) {
  const runs: number[] = [];
  let status = 0;
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    const res = await t.api(method, path, body);
    runs.push(performance.now() - start);
    status = res.status;
  }
  runs.sort((a, b) => a - b);
  return { status, median: runs[2]! };
}

describe(`at ${DISHES} dishes and ${COOKS} cooks`, () => {
  const cases: [string, string, string, unknown?][] = [
    ['Plan, one week', 'GET', `/plan?from=2026-11-10&to=2026-11-16`],
    ['Plan, three weeks', 'GET', `/plan?from=2026-11-03&to=2026-11-23`],
    ['Dishes list', 'GET', '/dishes'],
    ['Dishes list by average', 'GET', '/dishes?sort=average'],
    ['Search while adding', 'GET', '/dishes?q=chi'],
    ['Dish page', 'GET', `/dishes/d7`],
    ['Rating sheet', 'GET', '/days/2026-11-03'],
    ['Cook summary', 'GET', '/cooks/c30'],
    ['Save a star', 'PUT', '/cooks/c30/feedback/:rater', { stars: 4 }],
    ['Bootstrap', 'GET', '/bootstrap'],
    ['Suggested dishes', 'GET', '/suggestions'],
  ];

  it.each(cases)(`%s answers within ${BUDGET_MS}ms`, async (_label, method, path, body) => {
    const { status, median } = await timed(method, path.replace(':rater', raterId), body);
    expect(status).toBeLessThan(300);
    expect(median).toBeLessThan(BUDGET_MS);
  });

  it('the data is the size it claims', () => {
    const count = (table: string) =>
      t.db.$client.prepare(`SELECT count(*) FROM ${table}`).pluck().get() as number;
    expect(count('dish')).toBe(DISHES);
    expect(count('cook')).toBe(COOKS);
    expect(count('feedback')).toBeGreaterThan(5000);
    expect(count('dish WHERE recipe IS NOT NULL')).toBeGreaterThan(300);
  });
});
