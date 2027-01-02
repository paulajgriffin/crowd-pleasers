/**
 * /api/dishes (design 6.4–6.6, 7, 9): list and search, detail, create, edit,
 * delete with its guard, the dish photo, and photo-from-link on save.
 */
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { addDays } from '../../src/shared/dates';
import {
  Dish,
  DishDetail,
  DishListItem,
  ErrorBody,
  IdeasView,
  Photo,
  PlanView,
  RECIPE_EXTRAS_MAX,
  type DishSort,
} from '../../src/shared/types';
import { createFakeApi } from '../../src/web/api/fake';
import { createFakeStore, setFakeDelay } from '../../src/web/api/fake/store';
import { cook, dish, feedback, household, photo } from '../../src/server/db/schema';
import { setFetchTransport } from '../../src/server/fetch-guard';
import { MAX_UPLOAD_BYTES } from '../../src/server/photos';
import { createTestServer, testJpeg, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => {
  t?.cleanup();
  setFetchTransport(null);
});

const List = z.array(DishListItem);
const errorOf = (body: unknown) => ErrorBody.parse(body).error;

const mixBake = {
  '@context': 'https://schema.org',
  '@type': 'Recipe',
  recipeIngredient: ['1 egg'],
  recipeInstructions: [
    { '@type': 'HowToStep', text: 'Mix.' },
    { '@type': 'HowToStep', text: 'Bake.' },
  ],
};

/** The fake Api on the same fixtures and the same "today" as the test server. */
function fakeFor(server: TestServer) {
  setFakeDelay(0);
  vi.useFakeTimers({ now: server.clock.now, toFake: ['Date'] });
  try {
    const store = createFakeStore(server.household.timezone);
    // Its views are read after the clock is real again: keep the server's day.
    return createFakeApi({ ...store, today: () => server.today });
  } finally {
    vi.useRealTimers();
  }
}

/** Requests from the fake internet: a picture at cdn.example, nothing else. */
let fetched: string[];
let jpeg: Uint8Array;
beforeEach(async () => {
  fetched = [];
  jpeg = await testJpeg(800, 600);
  setFetchTransport({
    async lookup(host) {
      if (host === 'cdn.example') return [{ address: '93.184.216.34', family: 4 }];
      if (host === 'home.example') return [{ address: '192.168.1.20', family: 4 }];
      throw new Error('ENOTFOUND');
    },
    async get(url) {
      fetched.push(url.href);
      if (url.pathname.endsWith('.jpg')) {
        return new Response(new Uint8Array(jpeg), { headers: { 'content-type': 'image/jpeg' } });
      }
      if (url.pathname.endsWith('.broken')) {
        return new Response('not really a jpeg', { headers: { 'content-type': 'image/jpeg' } });
      }
      return new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
    },
  });
});

function photoRows(dishId: string) {
  return t.db.select().from(photo).where(eq(photo.dishId, dishId)).all();
}

// ---------------------------------------------------------------------------

describe('GET /api/dishes', () => {
  it('lists every dish with cover and stats, by name by default', async () => {
    t = await createTestServer();
    const b = t.make.dish({ name: 'burgers' });
    t.make.dish({ name: 'Apple pie' });
    const c = t.make.cook({ dishId: b.id, date: addDays(t.today, -1) });
    const p = t.make.person();
    t.make.feedback({ cookId: c.id, personId: p.id, stars: 4 });
    const res = await t.api('GET', '/dishes');
    expect(res.status).toBe(200);
    const list = List.parse(res.body);
    expect(list.map((d) => d.name)).toEqual(['Apple pie', 'burgers']);
    expect(list[1]!.stats).toEqual({
      average: 4,
      ratingCount: 1,
      timesCooked: 1,
      lastCooked: addDays(t.today, -1),
    });
  });

  it('searches by name, ignoring case', async () => {
    t = await createTestServer();
    t.make.dish({ name: 'Ravioli' });
    t.make.dish({ name: 'Mushroom ravioli' });
    t.make.dish({ name: 'Risotto' });
    const res = await t.api('GET', '/dishes?q=RAV');
    // relevance: names starting with the query first
    expect(List.parse(res.body).map((d) => d.name)).toEqual(['Ravioli', 'Mushroom ravioli']);
  });

  it('searches the ingredient lists too, after names, and says which ingredient (design section 5)', async () => {
    t = await createTestServer();
    const withList = (recipeIngredient: string[]) =>
      ({
        '@context': 'https://schema.org',
        '@type': 'Recipe',
        recipeIngredient,
        recipeInstructions: 'Cook.',
      }) as const;
    t.make.dish({ name: 'Sunday soup', recipe: withList(['2 stalks celery, sliced', '1 onion']) });
    t.make.dish({ name: 'Celery salad', recipe: withList(['1 head celery']) });
    t.make.dish({ name: 'Ravioli' });
    const found = List.parse((await t.api('GET', '/dishes?q=celery')).body);
    expect(found.map((d) => [d.name, d.foundIn])).toEqual([
      ['Celery salad', []],
      ['Sunday soup', [{ before: '2 stalks ', food: 'celery' }]],
    ]);
    // Every word typed must be found: the onion is in the soup alone, and nothing has both with leek.
    const both = List.parse((await t.api('GET', '/dishes?q=celery%20onion')).body);
    expect(both.map((d) => d.name)).toEqual(['Sunday soup']);
    expect(both[0]!.foundIn).toHaveLength(2);
    expect(List.parse((await t.api('GET', '/dishes?q=celery%20leek')).body)).toEqual([]);
    // Without a search no row carries an ingredient.
    const all = List.parse((await t.api('GET', '/dishes')).body);
    expect(all.every((d) => d.foundIn.length === 0)).toBe(true);
  });

  it('rejects an unknown sort', async () => {
    t = await createTestServer();
    const res = await t.api('GET', '/dishes?sort=price');
    expect(res.status).toBe(400);
    expect(errorOf(res.body).code).toBe('invalid');
  });

  it.each<[string, DishSort | undefined]>([
    ['', undefined],
    ['', 'name'],
    ['', 'average'],
    ['', 'recent'],
    ['', 'added'],
    ['a', 'added'],
    ['r', undefined],
    ['r', 'average'],
    ['zzz', undefined],
  ])('matches the fake on the seed for q=%j sort=%j', async (q, sort) => {
    t = await createTestServer({ seed: true });
    const fake = fakeFor(t);
    const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(sort ? { sort } : {}) });
    const server = List.parse((await t.api('GET', `/dishes?${qs}`)).body);
    const expected = await fake.dishes.list({ q, sort });
    // Covers and site icons differ: the test seed stores no photo or icon files.
    const strip = (l: DishListItem[]) => l.map(({ cover: _c, siteIcon: _s, ...rest }) => rest);
    expect(strip(server)).toEqual(strip(expected));
  });
});

describe('dishes that need details (design section 5)', () => {
  const steps = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    recipeInstructions: 'Grill them.',
  } as const;

  it('lists only the dishes that need details with needs=details', async () => {
    t = await createTestServer();
    t.make.dish({ name: 'Ravioli' });
    t.make.dish({ name: 'Hamburgers', noRecipeNeeded: true });
    t.make.dish({ name: 'Chicken thighs', recipe: steps });
    t.make.dish({ name: 'Old stew', archivedAt: '2026-11-01T00:00:00.000Z' });
    t.make.dish({ name: 'Linked only', linkUrl: 'https://example.com/recipe' });

    const res = await t.api('GET', '/dishes?needs=details&sort=name');
    expect(res.status).toBe(200);
    const list = List.parse(res.body);
    expect(list.map((d) => d.name)).toEqual(['Linked only', 'Ravioli']);
    expect(list.every((d) => d.needsDetails)).toBe(true);

    const all = List.parse((await t.api('GET', '/dishes?sort=name')).body);
    expect(all.map((d) => [d.name, d.needsDetails])).toEqual([
      ['Chicken thighs', false],
      ['Hamburgers', false],
      ['Linked only', true],
      ['Ravioli', true],
    ]);
  });

  it('refuses a needs it does not know', async () => {
    t = await createTestServer();
    const res = await t.api('GET', '/dishes?needs=photos');
    expect(res.status).toBe(400);
    expect(errorOf(res.body).code).toBe('invalid');
  });

  it('a new dish can be saved as needing no recipe', async () => {
    t = await createTestServer();
    const res = await t.api('POST', '/dishes', { name: 'Hamburgers', noRecipeNeeded: true });
    expect(res.status).toBe(201);
    const d = Dish.parse(res.body);
    expect(d).toMatchObject({ noRecipeNeeded: true, needsDetails: false });
    expect(t.db.select().from(dish).where(eq(dish.id, d.id)).get()!.noRecipeNeeded).toBe(true);
  });

  it('an edit turns the switch on and off, and leaves it alone when it is not sent', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'Hamburgers' });
    const on = await t.api('PATCH', `/dishes/${d.id}`, { noRecipeNeeded: true });
    expect(Dish.parse(on.body)).toMatchObject({ noRecipeNeeded: true, needsDetails: false });
    const other = await t.api('PATCH', `/dishes/${d.id}`, { notes: 'With pickles' });
    expect(Dish.parse(other.body)).toMatchObject({ noRecipeNeeded: true, needsDetails: false });
    const off = await t.api('PATCH', `/dishes/${d.id}`, { noRecipeNeeded: false });
    expect(Dish.parse(off.body)).toMatchObject({ noRecipeNeeded: false, needsDetails: true });
  });

  it('a dish with a recipe never needs details, and the switch stands when it is emptied', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'Chicken thighs', recipe: steps, noRecipeNeeded: true });
    const page = await t.api('GET', `/dishes/${d.id}`);
    expect(DishDetail.parse(page.body)).toMatchObject({ needsDetails: false });
    const emptied = await t.api('PATCH', `/dishes/${d.id}`, { recipe: null });
    expect(Dish.parse(emptied.body)).toMatchObject({ noRecipeNeeded: true, needsDetails: false });
    const off = await t.api('PATCH', `/dishes/${d.id}`, { noRecipeNeeded: false });
    expect(Dish.parse(off.body)).toMatchObject({ needsDetails: true });
  });

  it('says so on the dish’s cards on the Plan', async () => {
    t = await createTestServer();
    const bare = t.make.dish({ name: 'Ravioli' });
    const fine = t.make.dish({ name: 'Hamburgers', noRecipeNeeded: true });
    t.make.cook({ dishId: bare.id });
    t.make.cook({ dishId: fine.id });
    const res = await t.api('GET', `/plan?from=${t.today}&to=${t.today}`);
    const cooks = PlanView.parse(res.body).days[0]!.cooks;
    expect(cooks.map((c) => [c.dish.name, c.dish.needsDetails])).toEqual([
      ['Ravioli', true],
      ['Hamburgers', false],
    ]);
  });
});

describe('GET /api/dishes/:id', () => {
  it('returns the dish page: stats, per-person averages, counted history newest first', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'Galette', linkUrl: 'https://example.com/g', notes: 'a\nb' });
    const penny = t.make.person({ name: 'Penny' });
    const theo = t.make.person({ name: 'Theo' });
    const older = t.make.cook({ dishId: d.id, date: addDays(t.today, -7) });
    const newer = t.make.cook({ dishId: d.id, date: addDays(t.today, -1) });
    const unrated = t.make.cook({ dishId: d.id, date: addDays(t.today, -3) }); // counted too
    t.make.cook({ dishId: d.id, date: t.today }); // tonight, not rated yet: not counted
    t.make.feedback({ cookId: older.id, personId: penny.id, stars: 5 });
    t.make.feedback({ cookId: older.id, personId: theo.id, stars: 2, comment: 'dry' });
    t.make.feedback({ cookId: newer.id, personId: penny.id, stars: 4, madeIt: true });
    const res = await t.api('GET', `/dishes/${d.id}`);
    expect(res.status).toBe(200);
    const detail = DishDetail.parse(res.body);
    expect(detail.stats).toEqual({
      average: 3.7,
      ratingCount: 3,
      timesCooked: 3,
      lastCooked: addDays(t.today, -1),
    });
    expect(detail.perPerson.map((p) => [p.person.name, p.average])).toEqual([
      ['Penny', 4.5],
      ['Theo', 2],
    ]);
    expect(detail.history.map((h) => h.id)).toEqual([newer.id, unrated.id, older.id]);
    expect(detail.notes).toBe('a\nb');
    expect(detail.canDelete).toBe(false);
  });

  it('matches the fake for every seeded dish (apart from photo URLs)', async () => {
    t = await createTestServer({ seed: true });
    const fake = fakeFor(t);
    const list = List.parse((await t.api('GET', '/dishes')).body);
    for (const item of list) {
      const server = DishDetail.parse((await t.api('GET', `/dishes/${item.id}`)).body);
      const expected = await fake.dishes.get(item.id);
      // The test seed stores no photo files, so compare what photos cannot change.
      const pick = (d: DishDetail) => ({
        name: d.name,
        linkUrl: d.linkUrl,
        notes: d.notes,
        average: d.stats.average,
        ratingCount: d.stats.ratingCount,
        perPerson: d.perPerson,
      });
      expect(pick(server)).toEqual(pick(expected));
    }
  });

  it('404s with the fake message', async () => {
    t = await createTestServer();
    const res = await t.api('GET', '/dishes/nope');
    expect(res.status).toBe(404);
    expect(errorOf(res.body)).toEqual({
      code: 'not_found',
      message: 'That dish no longer exists.',
    });
  });

  it('never shows another household’s dish', async () => {
    t = await createTestServer();
    t.db.insert(household).values({ id: 'h-other', name: 'Other', timezone: 'UTC' }).run();
    t.make.dish({ id: 'd-other', householdId: 'h-other', name: 'Secret stew' });
    expect((await t.api('GET', '/dishes/d-other')).status).toBe(404);
    expect((await t.api('PATCH', '/dishes/d-other', { notes: 'x' })).status).toBe(404);
    expect((await t.api('DELETE', '/dishes/d-other')).status).toBe(404);
    expect(List.parse((await t.api('GET', '/dishes')).body)).toEqual([]);
    // Names are unique per household, so the same name is fine here.
    expect((await t.api('POST', '/dishes', { name: 'Secret stew' })).status).toBe(201);
  });
});

describe('POST /api/dishes', () => {
  it('creates a dish with only a name', async () => {
    t = await createTestServer();
    const res = await t.api('POST', '/dishes', { name: '  Pad thai  ' });
    expect(res.status).toBe(201);
    const d = Dish.parse(res.body);
    expect(d).toEqual({
      id: d.id,
      name: 'Pad thai',
      linkUrl: null,
      cookbookTitle: null,
      cookbookPage: null,
      recipe: null,
      // Worked out from the name (design section 5, Dish details).
      details: {
        course: 'Main',
        cuisine: [],
        method: [],
        totalMinutes: null,
        handsOnMinutes: null,
        author: null,
        description: null,
        workedOut: ['course'],
      },
      // Given by the app when the dish was added (design section 5, Tags).
      tags: [{ id: d.tags[0]?.id, group: 'kind', name: 'Pasta and noodles' }],
      notes: null,
      photo: null,
      siteIcon: null,
      // No recipe text, and nobody has said it needs none (design section 5).
      noRecipeNeeded: false,
      needsDetails: true,
    });
    const row = t.db.select().from(dish).where(eq(dish.id, d.id)).get()!;
    expect(row.tagsAssignedAt).toBe(t.clock.now.toISOString());
    expect(row.nameKey).toBe('pad thai');
    expect(row.householdId).toBe(t.household.id);
    expect(row.createdAt).toBe(t.clock.now.toISOString());
  });

  it('stores every field; blank optional text becomes null', async () => {
    t = await createTestServer();
    const res = await t.api('POST', '/dishes', {
      name: 'Cheesecake',
      linkUrl: 'https://example.com/cheesecake',
      cookbookTitle: 'The Book',
      cookbookPage: '142-3',
      recipe: mixBake,
      notes: '   ',
    });
    expect(Dish.parse(res.body)).toMatchObject({
      linkUrl: 'https://example.com/cheesecake',
      cookbookTitle: 'The Book',
      cookbookPage: '142-3',
      recipe: mixBake,
      notes: null,
    });
    const id = (res.body as { id: string }).id;
    // Stored as JSON-LD text in the recipe column.
    const raw = t.db.$client.prepare('SELECT recipe FROM dish WHERE id = ?').get(id) as {
      recipe: string;
    };
    expect(JSON.parse(raw.recipe)).toEqual(mixBake);
  });

  it('refuses a link that is not a web address, with the fake message, and saves nothing', async () => {
    t = await createTestServer();
    for (const linkUrl of ['javascript:alert(1)', 'file:///etc/passwd', 'example.com/soup']) {
      const res = await t.api('POST', '/dishes', { name: 'Soup', linkUrl });
      expect(res.status).toBe(400);
      expect(errorOf(res.body)).toEqual({
        code: 'invalid',
        message: 'A link has to start with http:// or https://.',
      });
    }
    expect(t.db.select().from(dish).all()).toHaveLength(0);
  });

  it("stores and returns a recipe's other properties as given, and keeps them on edit", async () => {
    t = await createTestServer();
    const imported = {
      ...mixBake,
      name: 'Mix and bake',
      prepTime: 'PT10M',
      nutrition: { '@type': 'NutritionInformation', calories: '300 kcal' },
      author: [{ '@type': 'Person', name: 'Someone' }],
    };
    const created = await t.api('POST', '/dishes', { name: 'Cake', recipe: imported });
    expect(created.status).toBe(201);
    const id = (created.body as { id: string }).id;
    expect(DishDetail.parse((await t.api('GET', `/dishes/${id}`)).body).recipe).toEqual(imported);

    const edited = { ...imported, recipeIngredient: ['2 eggs'] };
    await t.api('PATCH', `/dishes/${id}`, { recipe: edited });
    const raw = t.db.$client.prepare('SELECT recipe FROM dish WHERE id = ?').get(id) as {
      recipe: string;
    };
    expect(JSON.parse(raw.recipe)).toEqual(edited);
  });

  it("shows a recipe's details as the page gave them, and works out the rest", async () => {
    t = await createTestServer();
    const imported = {
      ...mixBake,
      recipeCategory: 'Cake, Dessert',
      recipeCuisine: 'Turkish, italian',
      suitableForDiet: 'https://schema.org/VegetarianDiet',
      prepTime: 'PT10M',
      cookTime: 'PT50M',
      author: [{ '@type': 'Person', name: 'Someone' }],
      description: '<p>Quick &amp; plain.</p>',
    };
    const created = await t.api('POST', '/dishes', { name: 'Sheet-pan cake', recipe: imported });
    expect(Dish.parse(created.body).details).toEqual({
      course: 'Dessert',
      cuisine: ['Turkish', 'Italian'],
      method: ['Sheet pan'],
      totalMinutes: 60,
      handsOnMinutes: 10,
      author: 'Someone',
      description: 'Quick & plain.',
      workedOut: ['method'],
    });
    // The page's diet is not a detail: it gave the dish that tag (design section 5, Tags, Diet).
    expect(
      Dish.parse(created.body)
        .tags.filter((tag) => tag.group === 'free')
        .map((tag) => tag.name),
    ).toEqual(['Vegetarian']);
  });

  it('keeps details on a dish without recipe text, which is still not a recipe', async () => {
    t = await createTestServer();
    const details = {
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      recipeCategory: [],
      totalTime: 'PT20M',
    };
    const created = await t.api('POST', '/dishes', { name: 'Mashed potatoes', recipe: details });
    expect(created.status).toBe(201);
    const d = Dish.parse(created.body);
    expect(d.recipe).toEqual(details);
    // "None" was chosen for the course, so the app does not work out Side.
    expect(d.details).toMatchObject({ course: null, totalMinutes: 20, workedOut: [] });

    // Not a recipe to cook from, so it is not on Try something new.
    const ideas = IdeasView.parse((await t.api('GET', '/ideas')).body);
    expect(ideas.shelves.flatMap((shelf) => shelf.dishes.map((item) => item.id))).not.toContain(
      d.id,
    );

    const cleared = await t.api('PATCH', `/dishes/${d.id}`, { recipe: null });
    expect(Dish.parse(cleared.body).details).toMatchObject({
      course: 'Side',
      workedOut: ['course'],
    });
  });

  it('refuses a recipe whose other properties are over the limit', async () => {
    t = await createTestServer();
    const recipe = { ...mixBake, description: 'x'.repeat(RECIPE_EXTRAS_MAX) };
    expect((await t.api('POST', '/dishes', { name: 'Huge', recipe })).status).toBe(400);
  });

  it('refuses a recipe that is not the stored JSON-LD shape', async () => {
    t = await createTestServer();
    for (const recipe of [
      'Mix.\nBake.',
      { '@type': 'Recipe', recipeIngredient: ['1 egg'] },
      { '@context': 'https://schema.org', '@type': 'Recipe' },
      { ...mixBake, recipeIngredient: [] },
      { ...mixBake, recipeInstructions: [{ '@type': 'HowToStep', text: '  ' }] },
    ]) {
      const res = await t.api('POST', '/dishes', { name: 'Bad recipe', recipe });
      expect(res.status, JSON.stringify(recipe)).toBe(400);
    }
  });

  it('refuses a duplicate name, ignoring case and spaces, with the fake message', async () => {
    t = await createTestServer();
    setFakeDelay(0);
    t.make.dish({ name: 'Zucchini bread' });
    const res = await t.api('POST', '/dishes', { name: '  ZUCCHINI bread ' });
    expect(res.status).toBe(409);
    expect(errorOf(res.body)).toEqual({
      code: 'conflict',
      message: 'There is already a dish called “ZUCCHINI bread”.',
    });
    const fake = createFakeApi();
    await fake.dishes.create({ name: 'Zucchini bread' });
    await expect(fake.dishes.create({ name: '  ZUCCHINI bread ' })).rejects.toMatchObject(
      errorOf(res.body),
    );
  });

  it('compares non-ASCII names case-insensitively too', async () => {
    t = await createTestServer();
    expect((await t.api('POST', '/dishes', { name: 'Œufs à la neige' })).status).toBe(201);
    expect((await t.api('POST', '/dishes', { name: 'ŒUFS À LA NEIGE' })).status).toBe(409);
  });

  it.each([[{}], [{ name: '' }], [{ name: '  ' }], [{ name: 'X', photoFromUrl: 'not a url' }]])(
    'refuses %j as invalid',
    async (body) => {
      t = await createTestServer();
      const res = await t.api('POST', '/dishes', body);
      expect(res.status).toBe(400);
      expect(errorOf(res.body).code).toBe('invalid');
    },
  );

  it('downloads photoFromUrl and stores it as the dish photo', async () => {
    t = await createTestServer();
    const res = await t.api('POST', '/dishes', {
      name: 'Soup',
      photoFromUrl: 'https://cdn.example/soup.jpg',
    });
    expect(res.status).toBe(201);
    const d = Dish.parse(res.body);
    expect(d.photo).toEqual({
      id: d.photo!.id,
      url: `/photos/${d.photo!.id}.jpg`,
      thumbUrl: `/photos/${d.photo!.id}-thumb.jpg`,
    });
    expect(fetched).toEqual(['https://cdn.example/soup.jpg']);
    expect(await t.photoFilesExist(d.photo!.id)).toBe(true);
    expect(photoRows(d.id)).toMatchObject([{ sourceUrl: 'https://cdn.example/soup.jpg' }]);
    const served = await t.app.request(d.photo!.url);
    expect(served.status).toBe(200);
  });

  it.each([
    ['a private address', 'http://home.example/pic.jpg'],
    ['a loopback literal', 'http://127.0.0.1:8787/pic.jpg'],
    ['a page, not an image', 'https://cdn.example/page'],
    ['an unreadable image', 'https://cdn.example/pic.broken'],
    ['a host that does not resolve', 'https://nowhere.example/pic.jpg'],
  ])('saves the dish without a photo when photoFromUrl is %s', async (_what, url) => {
    t = await createTestServer();
    const res = await t.api('POST', '/dishes', { name: 'Soup', photoFromUrl: url });
    expect(res.status).toBe(201);
    const d = Dish.parse(res.body);
    expect(d.photo).toBeNull();
    expect(t.db.select().from(photo).all()).toEqual([]);
    const { readdirSync } = await import('node:fs');
    expect(readdirSync(t.photos.dir)).toEqual([]);
  });

  it('two saves racing for one name: the unique index decides, with the friendly message', async () => {
    t = await createTestServer();
    // Both requests pass the name check while their photos download.
    setFetchTransport({
      lookup: async () => [{ address: '93.184.216.34', family: 4 }],
      get: async () => {
        await new Promise((r) => setTimeout(r, 30));
        return new Response(new Uint8Array(jpeg), { headers: { 'content-type': 'image/jpeg' } });
      },
    });
    const body = (name: string) => ({ name, photoFromUrl: 'https://cdn.example/x.jpg' });
    const [a, b] = await Promise.all([
      t.api('POST', '/dishes', body('Tacos')),
      t.api('POST', '/dishes', body('tacos')),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const lost = a.status === 409 ? a : b;
    expect(errorOf(lost.body).message).toMatch(/^There is already a dish called “[Tt]acos”\.$/);
    // The loser's downloaded photo was cleaned up; only the winner's files remain.
    const { readdirSync } = await import('node:fs');
    expect(readdirSync(t.photos.dir)).toHaveLength(2);
    expect(t.db.select().from(photo).all()).toHaveLength(1);
  });

  it('does not download anything for a duplicate name', async () => {
    t = await createTestServer();
    t.make.dish({ name: 'Soup' });
    const res = await t.api('POST', '/dishes', {
      name: 'soup',
      photoFromUrl: 'https://cdn.example/soup.jpg',
    });
    expect(res.status).toBe(409);
    expect(fetched).toEqual([]);
  });
});

describe('PATCH /api/dishes/:id', () => {
  it('edits only the fields sent and bumps updated_at', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'Risotto', notes: 'stir', cookbookTitle: 'Book' });
    const res = await t.api('PATCH', `/dishes/${d.id}`, { notes: 'stir more', cookbookTitle: '' });
    expect(res.status).toBe(200);
    expect(Dish.parse(res.body)).toMatchObject({
      name: 'Risotto',
      notes: 'stir more',
      cookbookTitle: null,
    });
    const row = t.db.select().from(dish).where(eq(dish.id, d.id)).get()!;
    expect(row.updatedAt).toBe(t.clock.now.toISOString());
    expect(row.createdAt).toBe(d.createdAt);
  });

  it('renames, keeping name_key in step; a change of case on itself is fine', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'risotto' });
    const res = await t.api('PATCH', `/dishes/${d.id}`, { name: ' Classic Risotto ' });
    expect(Dish.parse(res.body).name).toBe('Classic Risotto');
    expect(t.db.select().from(dish).where(eq(dish.id, d.id)).get()!.nameKey).toBe(
      'classic risotto',
    );
    const recase = await t.api('PATCH', `/dishes/${d.id}`, { name: 'CLASSIC risotto' });
    expect(recase.status).toBe(200);
  });

  it('refuses a name another dish has, with the fake message', async () => {
    t = await createTestServer();
    t.make.dish({ name: 'Ravioli' });
    const d = t.make.dish({ name: 'Gnocchi' });
    const res = await t.api('PATCH', `/dishes/${d.id}`, { name: 'ravioli' });
    expect(res.status).toBe(409);
    expect(errorOf(res.body)).toEqual({
      code: 'conflict',
      message: 'There is already a dish called “ravioli”.',
    });
    expect(t.db.select().from(dish).where(eq(dish.id, d.id)).get()!.name).toBe('Gnocchi');
  });

  it('refuses a link that is not a web address and keeps the dish as it was', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'Soup', linkUrl: 'https://example.com/soup' });
    const res = await t.api('PATCH', `/dishes/${d.id}`, {
      notes: 'changed',
      linkUrl: 'javascript:alert(1)',
    });
    expect(res.status).toBe(400);
    expect(errorOf(res.body)).toEqual({
      code: 'invalid',
      message: 'A link has to start with http:// or https://.',
    });
    const row = t.db.select().from(dish).where(eq(dish.id, d.id)).get()!;
    expect(row).toMatchObject({ linkUrl: 'https://example.com/soup', notes: d.notes });
    // An edit that sends no link, or empties it, is not held up.
    expect((await t.api('PATCH', `/dishes/${d.id}`, { notes: 'changed' })).status).toBe(200);
    const emptied = await t.api('PATCH', `/dishes/${d.id}`, { linkUrl: '' });
    expect(Dish.parse(emptied.body).linkUrl).toBeNull();
  });

  it('refuses an empty name; 404s for an unknown dish', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const empty = await t.api('PATCH', `/dishes/${d.id}`, { name: ' ' });
    expect(empty.status).toBe(400);
    expect(errorOf(empty.body)).toEqual({ code: 'invalid', message: 'Name is required' });
    const missing = await t.api('PATCH', '/dishes/nope', { notes: 'x' });
    expect(missing.status).toBe(404);
    expect(errorOf(missing.body).message).toBe('That dish no longer exists.');
  });

  it('photoFromUrl replaces the existing photo and removes its files', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const old = await t.make.photo({ dishId: d.id });
    const res = await t.api('PATCH', `/dishes/${d.id}`, {
      photoFromUrl: 'https://cdn.example/new.jpg',
    });
    const updated = Dish.parse(res.body);
    expect(updated.photo!.id).not.toBe(old.id);
    expect(photoRows(d.id)).toHaveLength(1);
    expect(await t.photoFilesExist(old.id)).toBe(false);
    expect(await t.photoFilesExist(updated.photo!.id)).toBe(true);
  });

  it('a failed photoFromUrl keeps the existing photo and still saves the edit', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'Old' });
    const old = await t.make.photo({ dishId: d.id });
    const res = await t.api('PATCH', `/dishes/${d.id}`, {
      name: 'New',
      photoFromUrl: 'http://home.example/x.jpg',
    });
    expect(res.status).toBe(200);
    expect(Dish.parse(res.body)).toMatchObject({ name: 'New', photo: { id: old.id } });
    expect(await t.photoFilesExist(old.id)).toBe(true);
  });
});

describe('DELETE /api/dishes/:id', () => {
  it('deletes a never-cooked dish with its untouched cooks and its photo (204, no body)', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const planned = t.make.cook({ dishId: d.id, date: addDays(t.today, 2) });
    const tonight = t.make.cook({ dishId: d.id, date: t.today }); // no feedback yet
    const own = await t.make.photo({ dishId: d.id });
    const other = t.make.cook(); // another dish, untouched by this
    const detail = DishDetail.parse((await t.api('GET', `/dishes/${d.id}`)).body);
    expect(detail.canDelete).toBe(true);

    const res = await t.app.request(`/api/dishes/${d.id}`, { method: 'DELETE' });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(t.db.select().from(dish).where(eq(dish.id, d.id)).all()).toEqual([]);
    const cookIds = t.db
      .select()
      .from(cook)
      .all()
      .map((c) => c.id);
    expect(cookIds).not.toContain(planned.id);
    expect(cookIds).not.toContain(tonight.id);
    expect(cookIds).toContain(other.id);
    expect(t.db.select().from(photo).all()).toEqual([]);
    expect(await t.photoFilesExist(own.id)).toBe(false);
    expect((await t.api('GET', `/dishes/${d.id}`)).status).toBe(404);
  });

  it('also clears any empty leftovers on its cooks', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const c = t.make.cook({ dishId: d.id, date: t.today });
    const p = t.make.person();
    // An empty row should never be stored, but must not block the delete if it is.
    t.make.feedback({ cookId: c.id, personId: p.id });
    expect((await t.api('DELETE', `/dishes/${d.id}`)).status).toBe(204);
    expect(t.db.select().from(feedback).all()).toEqual([]);
  });

  it.each([
    ['stars', { stars: 3 }],
    ['a comment', { comment: 'dry' }],
    ['"I made it"', { madeIt: true }],
  ])('refuses once the dish has been cooked (%s), with the fake message', async (_w, fields) => {
    t = await createTestServer();
    const d = t.make.dish();
    const c = t.make.cook({ dishId: d.id });
    const p = t.make.person();
    t.make.feedback({ cookId: c.id, personId: p.id, ...fields });
    const res = await t.api('DELETE', `/dishes/${d.id}`);
    expect(res.status).toBe(422);
    expect(errorOf(res.body)).toEqual({
      code: 'rule',
      message: 'A dish that has been cooked cannot be deleted. You can rename it instead.',
    });
    expect(t.db.select().from(dish).all()).toHaveLength(1);
  });

  it('refuses a dish with a past day nobody rated, until it is taken off that day', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const c = t.make.cook({ dishId: d.id, date: addDays(t.today, -1) });
    const detail = DishDetail.parse((await t.api('GET', `/dishes/${d.id}`)).body);
    expect(detail.stats).toMatchObject({ timesCooked: 1, lastCooked: c.date, average: null });
    expect(detail.history.map((h) => h.id)).toEqual([c.id]);
    expect((await t.api('DELETE', `/dishes/${d.id}`)).status).toBe(422);
    expect((await t.api('DELETE', `/cooks/${c.id}`)).status).toBe(204);
    expect((await t.api('DELETE', `/dishes/${d.id}`)).status).toBe(204);
  });

  it('refuses when its only activity is a cook photo', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const c = t.make.cook({ dishId: d.id });
    await t.make.photo({ cookId: c.id });
    expect((await t.api('DELETE', `/dishes/${d.id}`)).status).toBe(422);
  });

  it('404s for an unknown dish', async () => {
    t = await createTestServer();
    const res = await t.api('DELETE', '/dishes/nope');
    expect(res.status).toBe(404);
    expect(errorOf(res.body).code).toBe('not_found');
  });
});

describe('PUT /api/dishes/:id/photo', () => {
  it('stores an upload as the dish photo', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const res = await t.upload('PUT', `/dishes/${d.id}/photo`, await testJpeg());
    expect(res.status).toBe(200);
    const p = Photo.parse(res.body);
    expect(p).toEqual({
      id: p.id,
      url: `/photos/${p.id}.jpg`,
      thumbUrl: `/photos/${p.id}-thumb.jpg`,
    });
    expect(await t.photoFilesExist(p.id)).toBe(true);
    expect(photoRows(d.id)).toMatchObject([{ id: p.id, sourceUrl: null, cookId: null }]);
    const detail = DishDetail.parse((await t.api('GET', `/dishes/${d.id}`)).body);
    expect(detail.photo).toEqual(p);
    expect(detail.cover).toEqual(p);
  });

  it('replaces an existing photo, deleting the old row and files', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const first = Photo.parse((await t.upload('PUT', `/dishes/${d.id}/photo`, jpeg)).body);
    const second = Photo.parse((await t.upload('PUT', `/dishes/${d.id}/photo`, jpeg)).body);
    expect(second.id).not.toBe(first.id);
    expect(photoRows(d.id).map((r) => r.id)).toEqual([second.id]);
    expect(await t.photoFilesExist(first.id)).toBe(false);
    expect(await t.photoFilesExist(second.id)).toBe(true);
  });

  it('refuses a file that is not a photo and keeps the current one', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const current = await t.make.photo({ dishId: d.id });
    const res = await t.upload('PUT', `/dishes/${d.id}/photo`, new TextEncoder().encode('nope'));
    expect(res.status).toBe(400);
    expect(errorOf(res.body).code).toBe('invalid');
    expect(photoRows(d.id).map((r) => r.id)).toEqual([current.id]);
    expect(await t.photoFilesExist(current.id)).toBe(true);
  });

  it('refuses a photo over 15 MB with a message, and keeps the current one', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const current = await t.make.photo({ dishId: d.id });
    const res = await t.upload(
      'PUT',
      `/dishes/${d.id}/photo`,
      new Uint8Array(MAX_UPLOAD_BYTES + 1),
    );
    expect(res.status).toBe(400);
    expect(errorOf(res.body)).toEqual({
      code: 'invalid',
      message: 'That photo is too large (15 MB at most).',
    });
    expect(photoRows(d.id).map((r) => r.id)).toEqual([current.id]);
    expect(await t.photoFilesExist(current.id)).toBe(true);
  });

  it('refuses a request without a file', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const res = await t.app.request(`/api/dishes/${d.id}/photo`, {
      method: 'PUT',
      body: new FormData(),
    });
    expect(res.status).toBe(400);
    expect(errorOf(await res.json()).code).toBe('invalid');
  });

  it('404s for an unknown dish', async () => {
    t = await createTestServer();
    const res = await t.upload('PUT', '/dishes/nope/photo', jpeg);
    expect(res.status).toBe(404);
    expect(errorOf(res.body).message).toBe('That dish no longer exists.');
  });
});

describe('DELETE /api/dishes/:id/photo', () => {
  it('removes the dish photo and its files (204, no body)', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const p = await t.make.photo({ dishId: d.id });
    const res = await t.app.request(`/api/dishes/${d.id}/photo`, { method: 'DELETE' });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(photoRows(d.id)).toEqual([]);
    expect(await t.photoFilesExist(p.id)).toBe(false);
    expect(DishDetail.parse((await t.api('GET', `/dishes/${d.id}`)).body).photo).toBeNull();
  });

  it('leaves cook photos alone, and the cover falls back to them', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const c = t.make.cook({ dishId: d.id });
    const cookPhoto = await t.make.photo({ cookId: c.id });
    await t.make.photo({ dishId: d.id });
    expect((await t.api('DELETE', `/dishes/${d.id}/photo`)).status).toBe(204);
    const detail = DishDetail.parse((await t.api('GET', `/dishes/${d.id}`)).body);
    expect(detail.cover?.id).toBe(cookPhoto.id);
    expect(await t.photoFilesExist(cookPhoto.id)).toBe(true);
  });

  it('is fine when there is no photo; 404s for an unknown dish', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    expect((await t.api('DELETE', `/dishes/${d.id}/photo`)).status).toBe(204);
    expect((await t.api('DELETE', '/dishes/nope/photo')).status).toBe(404);
  });
});
