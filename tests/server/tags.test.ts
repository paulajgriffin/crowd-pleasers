/**
 * Tags on the server (design section 5, Tags): the household's list, a dish
 * given its tags once when it is added, and finding dishes by tag and detail.
 */
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { STARTER_TAGS } from '../../src/shared/tags';
import { Dish, DishListItem, Recipe, Tag, TagList, type ErrorBody } from '../../src/shared/types';
import { dish, dishTag, tag, usageEvent } from '../../src/server/db/schema';
import {
  assignDietsIfBefore,
  assignIfUnassigned,
  dishesBeforeDiets,
  unassignedDishes,
} from '../../src/server/tags';
import { createTestServer } from '../helpers/server';

let t: Awaited<ReturnType<typeof createTestServer>>;
afterEach(() => t?.cleanup());

async function list() {
  return TagList.parse((await t.api('GET', '/tags')).body);
}
async function tagNamed(name: string) {
  const found = (await list()).flatMap((g) => g.tags).find((x) => x.name === name);
  if (!found) throw new Error(`no tag called ${name}`);
  return found;
}
async function addDish(body: Record<string, unknown>) {
  const res = await t.api('POST', '/dishes', body);
  expect(res.status).toBe(201);
  return Dish.parse(res.body);
}
const names = (d: { tags: { name: string }[] }) => d.tags.map((x) => x.name);
async function found(query: string) {
  const res = await t.api('GET', `/dishes?${query}`);
  expect(res.status).toBe(200);
  return (res.body as unknown[]).map((d) => DishListItem.parse(d).name);
}
const events = (name: string) =>
  t.db
    .select()
    .from(usageEvent)
    .where(eq(usageEvent.name, name))
    .all()
    .map((e) => e.detail);

describe('the household’s list', () => {
  it('starts as the starter list, every group in order', async () => {
    t = await createTestServer();
    const groups = await list();
    expect(groups.map((g) => g.group)).toEqual([
      'main',
      'kind',
      'effort',
      'free',
      'occasion',
      'ours',
    ]);
    expect(groups.flatMap((g) => g.tags.map((x) => x.name))).toEqual(
      STARTER_TAGS.map((s) => s.name),
    );
    const chicken = await tagNamed('Chicken');
    expect(chicken).toEqual({
      id: chicken.id,
      group: 'main',
      name: 'Chicken',
      key: 'chicken',
      auto: true,
      dishCount: 0,
      foundCount: 0,
    });
    expect((await tagNamed('Dairy-free')).auto).toBe(true);
    expect((await tagNamed('Summer')).auto).toBe(false);
    expect((await list()).find((g) => g.group === 'free')!.tags.map((x) => x.name)).toEqual([
      'Vegan',
      'Vegetarian',
      'Pescatarian',
      'Dairy-free',
      'Gluten-free',
    ]);
  });

  it('adds a tag to a group, last, given by hand only', async () => {
    t = await createTestServer();
    const res = await t.api('POST', '/tags', { group: 'ours', name: '  Lunchbox  ' });
    expect(res.status).toBe(201);
    const made = Tag.parse(res.body);
    expect(made).toEqual({
      id: made.id,
      group: 'ours',
      name: 'Lunchbox',
      key: null,
      auto: false,
      dishCount: 0,
      foundCount: 0,
    });
    const ours = (await list()).find((g) => g.group === 'ours')!;
    expect(ours.tags.at(-1)?.name).toBe('Lunchbox');
    expect(events('tag_added')).toEqual([{ group: 'ours', starter: false }]);
  });

  it('refuses a name that is on the list, in whichever group and whatever the case', async () => {
    t = await createTestServer();
    const res = await t.api<ErrorBody>('POST', '/tags', { group: 'ours', name: 'chicken' });
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'conflict',
      message: "There's already a tag called chicken.",
    });
    const rename = await t.api<ErrorBody>('PATCH', `/tags/${(await tagNamed('Turkey')).id}`, {
      name: 'CHICKEN',
    });
    expect(rename.status).toBe(409);
  });

  it('refuses an empty name, a long one and an unknown group', async () => {
    t = await createTestServer();
    expect((await t.api('POST', '/tags', { group: 'ours', name: '  ' })).status).toBe(400);
    expect((await t.api('POST', '/tags', { group: 'ours', name: 'x'.repeat(31) })).status).toBe(
      400,
    );
    expect((await t.api('POST', '/tags', { group: 'colour', name: 'Red' })).status).toBe(400);
    expect((await t.api('PATCH', '/tags/nope', { name: 'Red' })).status).toBe(404);
    expect((await t.api('DELETE', '/tags/nope')).status).toBe(404);
  });

  it('renames a tag; a renamed starter tag is still the app’s to give', async () => {
    t = await createTestServer();
    const chicken = await tagNamed('Chicken');
    const res = await t.api('PATCH', `/tags/${chicken.id}`, { name: 'Poultry' });
    expect(Tag.parse(res.body)).toEqual({ ...chicken, name: 'Poultry' });
    expect(names(await addDish({ name: 'Grilled chicken thighs' }))).toEqual(['Poultry']);
    // Changing only its capitals is not a clash with itself.
    expect((await t.api('PATCH', `/tags/${chicken.id}`, { name: 'poultry' })).status).toBe(200);
    expect(events('tag_renamed')).toEqual([
      { group: 'main', starter: true },
      { group: 'main', starter: true },
    ]);
  });

  it('removes a tag from the list and from every dish, and stops giving it', async () => {
    t = await createTestServer();
    const first = await addDish({ name: 'Chicken noodle soup' });
    expect(names(first)).toEqual(['Chicken', 'Soup or stew']);
    const chicken = await tagNamed('Chicken');
    expect(chicken.dishCount).toBe(1);

    expect((await t.api('DELETE', `/tags/${chicken.id}`)).status).toBe(204);
    expect((await list()).flatMap((g) => g.tags).map((x) => x.name)).not.toContain('Chicken');
    expect(names(Dish.parse((await t.api('GET', `/dishes/${first.id}`)).body))).toEqual([
      'Soup or stew',
    ]);
    expect(names(await addDish({ name: 'Chicken pot pie' }))).toEqual(['Casserole']);
    expect(events('tag_removed')).toEqual([{ group: 'main', starter: true, dishes: 1 }]);

    // Added again by its name, in its group, the app gives it once more:
    // to dishes added from then on, not back to the old ones.
    const again = Tag.parse(
      (await t.api('POST', '/tags', { group: 'main', name: 'chicken' })).body,
    );
    expect(again.auto).toBe(true);
    expect(events('tag_added')).toEqual([{ group: 'main', starter: true }]);
    expect(names(await addDish({ name: 'Chicken tacos' }))).toEqual(['chicken', 'Tacos']);
    expect(names(Dish.parse((await t.api('GET', `/dishes/${first.id}`)).body))).toEqual([
      'Soup or stew',
    ]);
  });

  it('counts only dishes that are not archived', async () => {
    t = await createTestServer();
    const d = await addDish({ name: 'Chicken noodle soup' });
    await addDish({ name: 'Chicken tacos' });
    expect((await tagNamed('Chicken')).dishCount).toBe(2);
    await t.api('POST', `/dishes/${d.id}/archive`);
    expect((await tagNamed('Chicken')).dishCount).toBe(1);
  });

  it('keeps one household’s tags from another’s', async () => {
    t = await createTestServer();
    t.db
      .insert(tag)
      .values({
        id: 'theirs',
        householdId: (() => {
          t.db.run(`INSERT INTO household (id, name, timezone) VALUES ('h-other', 'Other', 'UTC')`);
          return 'h-other';
        })(),
        group: 'ours',
        name: 'Theirs',
        nameKey: 'theirs',
        key: null,
        position: 0,
        createdAt: 'now',
      })
      .run();
    expect((await list()).flatMap((g) => g.tags).map((x) => x.name)).not.toContain('Theirs');
    expect((await t.api('PATCH', '/tags/theirs', { name: 'Mine' })).status).toBe(404);
    expect((await t.api('DELETE', '/tags/theirs')).status).toBe(404);
    // The same name is free here, and their tag cannot be put on our dish.
    expect((await t.api('POST', '/tags', { group: 'ours', name: 'Theirs' })).status).toBe(201);
    expect(names(await addDish({ name: 'Toast', tagIds: ['theirs'] }))).toEqual([]);
  });
});

describe('a dish’s tags', () => {
  it('are given by the app when the dish is added without any', async () => {
    t = await createTestServer();
    const d = await addDish({
      name: 'Weeknight special',
      recipe: {
        '@context': 'https://schema.org',
        '@type': 'Recipe',
        recipeIngredient: ['8 chicken thighs', '1 lemon'],
        totalTime: 'PT25M',
      },
    });
    expect(d.tags).toEqual([
      { id: d.tags[0]!.id, group: 'main', name: 'Chicken' },
      { id: d.tags[1]!.id, group: 'effort', name: 'Quick' },
    ]);
    expect(events('dish_created')).toEqual([{ hasLink: false, hasRecipe: true, tags: 2 }]);
  });

  it('are stored as sent when the form sends them, the app’s own left out', async () => {
    t = await createTestServer();
    const kids = await tagNamed("Kids' pick");
    const soup = await tagNamed('Soup or stew');
    const d = await addDish({
      name: 'Chicken noodle soup',
      tagIds: [kids.id, soup.id, soup.id, 'no-such-tag'],
    });
    // In the groups' order, without Chicken (switched off on the form) or the unknown id.
    expect(names(d)).toEqual(['Soup or stew', "Kids' pick"]);
    expect(names(await addDish({ name: 'Chicken tacos', tagIds: [] }))).toEqual([]);
    const row = t.db.select().from(dish).where(eq(dish.id, d.id)).get()!;
    expect(row.tagsAssignedAt).toBe(t.clock.now.toISOString());
  });

  it('are never changed by the app after that', async () => {
    t = await createTestServer();
    const d = await addDish({ name: 'Chicken noodle soup' });
    const res = await t.api('PATCH', `/dishes/${d.id}`, {
      name: 'Beef tacos',
      recipe: {
        '@context': 'https://schema.org',
        '@type': 'Recipe',
        recipeIngredient: ['1 pound ground beef'],
        totalTime: 'PT20M',
      },
    });
    expect(names(Dish.parse(res.body))).toEqual(['Chicken', 'Soup or stew']);
  });

  it('are replaced by the ones an edit sends', async () => {
    t = await createTestServer();
    const d = await addDish({ name: 'Chicken noodle soup' });
    const dairyFree = await tagNamed('Dairy-free');
    const soup = await tagNamed('Soup or stew');
    const res = await t.api('PATCH', `/dishes/${d.id}`, { tagIds: [dairyFree.id, soup.id] });
    expect(names(Dish.parse(res.body))).toEqual(['Soup or stew', 'Dairy-free']);
    expect(
      names(Dish.parse((await t.api('PATCH', `/dishes/${d.id}`, { tagIds: [] })).body)),
    ).toEqual([]);
  });

  it('go with the dish when it is deleted', async () => {
    t = await createTestServer();
    const d = await addDish({ name: 'Chicken noodle soup' });
    expect(t.db.select().from(dishTag).all()).toHaveLength(2);
    expect((await t.api('DELETE', `/dishes/${d.id}`)).status).toBe(204);
    expect(t.db.select().from(dishTag).all()).toHaveLength(0);
  });

  it('are on the sample dishes, some given by hand', async () => {
    t = await createTestServer({ seed: true });
    const all = (await t.api<{ id: string; name: string }[]>('GET', '/dishes')).body;
    const tagsOf = async (name: string) =>
      names(
        Dish.parse((await t.api('GET', `/dishes/${all.find((d) => d.name === name)!.id}`)).body),
      );
    expect(await tagsOf('Black bean soup with toasted cumin seed crema')).toEqual([
      'Beans and lentils',
      'Soup or stew',
      // From its ingredient list: no meat or fish, sour cream, and no gluten.
      'Vegetarian',
      'Gluten-free',
      'Freezes well',
      'Make-ahead',
    ]);
    expect(await tagsOf('Mac and cheese')).toEqual([
      'Pasta and noodles',
      'Vegetarian',
      "Kids' pick",
    ]);
    expect(await tagsOf('New York cheesecake')).toEqual(['Company-worthy']);
    expect((await tagNamed('Chicken')).dishCount).toBeGreaterThan(0);
  });
});

describe('finding dishes', () => {
  async function dishes() {
    t = await createTestServer();
    await addDish({ name: 'Chicken noodle soup' });
    await addDish({
      name: 'Tuesday special',
      recipe: {
        '@context': 'https://schema.org',
        '@type': 'Recipe',
        recipeIngredient: ['8 chicken thighs'],
        totalTime: 'PT20M',
        recipeCuisine: 'Thai',
        suitableForDiet: ['https://schema.org/GlutenFreeDiet'],
      },
    });
    await addDish({ name: 'Roast delicata squash' });
    await addDish({ name: 'Beef tacos' });
    await addDish({ name: 'New York cheesecake' });
  }

  it('finds a dish by a tag as well as by its name, names first', async () => {
    await dishes();
    expect(await found('q=chicken&sort=relevance')).toEqual([
      'Chicken noodle soup',
      'Tuesday special',
    ]);
    expect(await found('q=quick')).toEqual(['Tuesday special']);
    expect(await found('q=quick+chicken')).toEqual(['Tuesday special']);
    expect(await found('q=veg')).toEqual(['Roast delicata squash']);
    expect(await found('q=noodle')).toEqual(['Chicken noodle soup']);
    expect(await found('q=zzz')).toEqual([]);
  });

  it('finds a dish by its course, cuisine and diets, stored or worked out', async () => {
    await dishes();
    expect(await found('q=side')).toEqual(['Roast delicata squash']);
    expect(await found('q=dessert')).toEqual(['New York cheesecake']);
    expect(await found('q=thai')).toEqual(['Tuesday special']);
    expect(await found('q=gluten')).toEqual(['Tuesday special']);
    expect(await found('q=mexican')).toEqual(['Beef tacos']);
  });

  it('filters by tags: any within a group, all across groups', async () => {
    await dishes();
    const chicken = (await tagNamed('Chicken')).id;
    const beef = (await tagNamed('Beef')).id;
    const quick = (await tagNamed('Quick')).id;
    expect(await found(`tag=${chicken}`)).toEqual(['Chicken noodle soup', 'Tuesday special']);
    expect(await found(`tag=${chicken}&tag=${beef}`)).toEqual([
      'Beef tacos',
      'Chicken noodle soup',
      'Tuesday special',
    ]);
    expect(await found(`tag=${chicken}&tag=${beef}&tag=${quick}`)).toEqual(['Tuesday special']);
    // With a search, and with an id that is not a tag.
    expect(await found(`tag=${chicken}&q=soup`)).toEqual(['Chicken noodle soup']);
    expect(await found(`tag=${chicken}&tag=gone`)).toEqual([
      'Chicken noodle soup',
      'Tuesday special',
    ]);
  });

  it('filters by course and diet', async () => {
    await dishes();
    expect(await found('course=Side&course=Dessert')).toEqual([
      'New York cheesecake',
      'Roast delicata squash',
    ]);
    // A diet is a tag, given here because the recipe's page says so.
    const glutenFree = (await tagNamed('Gluten-free')).id;
    const vegan = (await tagNamed('Vegan')).id;
    expect(await found(`tag=${glutenFree}`)).toEqual(['Tuesday special']);
    expect(await found(`tag=${glutenFree}&tag=${vegan}`)).toEqual([]);
    expect(await found(`course=Main&tag=${glutenFree}`)).toEqual(['Tuesday special']);
    expect((await t.api('GET', '/dishes?course=Supper')).status).toBe(400);
    // `diet=` was the filter's own list until diets became tags; now it is not read.
    expect(await found('diet=Keto')).toHaveLength(5);
  });

  it('filters by cuisine and method, stored or worked out, with the rest', async () => {
    await dishes();
    expect(await found('cuisine=Mexican')).toEqual(['Beef tacos']);
    // A cuisine of the household's own, in any case; any one of those chosen.
    expect(await found('cuisine=thai')).toEqual(['Tuesday special']);
    expect(await found('cuisine=Thai&cuisine=Mexican')).toEqual(['Beef tacos', 'Tuesday special']);
    // All across: a diet and a cuisine together.
    const glutenFree = (await tagNamed('Gluten-free')).id;
    expect(await found(`cuisine=Thai&tag=${glutenFree}`)).toEqual(['Tuesday special']);
    expect(await found(`cuisine=Mexican&tag=${glutenFree}`)).toEqual([]);
    expect(await found('method=Grill')).toEqual([]);
    expect((await t.api('GET', `/dishes?cuisine=${'x'.repeat(61)}`)).status).toBe(400);
  });

  it('needs every diet switched on', async () => {
    t = await createTestServer();
    const dairy = await tagNamed('Dairy-free');
    const nuts = Tag.parse(
      (await t.api('POST', '/tags', { group: 'free', name: 'Nut-free' })).body,
    );
    await addDish({ name: 'Rice bowls', tagIds: [dairy.id, nuts.id] });
    await addDish({ name: 'Peanut noodles', tagIds: [dairy.id] });
    expect(await found(`tag=${dairy.id}`)).toEqual(['Peanut noodles', 'Rice bowls']);
    expect(await found(`tag=${dairy.id}&tag=${nuts.id}`)).toEqual(['Rice bowls']);
  });
});

const withIngredients = (...lines: string[]) =>
  Recipe.parse({ '@context': 'https://schema.org', '@type': 'Recipe', recipeIngredient: lines });

describe('diets (design section 5, Tags, Diet)', () => {
  async function dishes() {
    t = await createTestServer();
    await addDish({
      name: 'Cranberry relish',
      recipe: withIngredients('1 pound cranberries', '2 cups sugar', '1 orange'),
    });
    await addDish({
      name: 'Potato gratin',
      recipe: withIngredients('4 pounds potatoes', '2 cups heavy cream', '2 cloves garlic'),
    });
    await addDish({
      name: 'Lemon salmon',
      recipe: withIngredients('2 salmon fillets', '1 lemon', '1 tablespoon olive oil'),
    });
    await addDish({
      name: 'Beef stew',
      recipe: withIngredients('2 pounds beef chuck', '1 quart beef stock', '3 carrots'),
    });
    await addDish({ name: 'Ravioli' });
  }
  const diets = async (name: string) => {
    const all = (await t.api<{ id: string; name: string }[]>('GET', '/dishes')).body;
    const d = Dish.parse(
      (await t.api('GET', `/dishes/${all.find((x) => x.name === name)!.id}`)).body,
    );
    return d.tags.filter((x) => x.group === 'free').map((x) => x.name);
  };

  it('are given from the ingredient list when a dish is added, the strictest that fits', async () => {
    await dishes();
    expect(await diets('Cranberry relish')).toEqual(['Vegan', 'Gluten-free']);
    expect(await diets('Potato gratin')).toEqual(['Vegetarian', 'Gluten-free']);
    expect(await diets('Lemon salmon')).toEqual(['Pescatarian', 'Dairy-free', 'Gluten-free']);
    // A stock has gluten in some brands: not Gluten-free.
    expect(await diets('Beef stew')).toEqual(['Dairy-free']);
    // Never from the name.
    expect(await diets('Ravioli')).toEqual([]);
  });

  it('let a stricter one answer for a looser one in the filter and in search', async () => {
    await dishes();
    const id = async (name: string) => (await tagNamed(name)).id;
    expect(await found(`tag=${await id('Vegan')}`)).toEqual(['Cranberry relish']);
    expect(await found(`tag=${await id('Vegetarian')}`)).toEqual([
      'Cranberry relish',
      'Potato gratin',
    ]);
    expect(await found(`tag=${await id('Pescatarian')}`)).toEqual([
      'Cranberry relish',
      'Lemon salmon',
      'Potato gratin',
    ]);
    expect(await found(`tag=${await id('Dairy-free')}`)).toEqual([
      'Beef stew',
      'Cranberry relish',
      'Lemon salmon',
    ]);
    // Every one switched on.
    expect(await found(`tag=${await id('Vegetarian')}&tag=${await id('Dairy-free')}`)).toEqual([
      'Cranberry relish',
    ]);
    // Typed, the name of a looser diet finds the stricter dishes too.
    expect(await found('q=vegetarian')).toEqual(['Cranberry relish', 'Potato gratin']);
    expect(await found('q=vegan')).toEqual(['Cranberry relish']);
  });

  it('say how many dishes have a tag, and how many it finds', async () => {
    await dishes();
    const counts = async (name: string) => {
      const x = await tagNamed(name);
      return [x.dishCount, x.foundCount];
    };
    expect(await counts('Vegan')).toEqual([1, 1]);
    expect(await counts('Vegetarian')).toEqual([1, 2]);
    expect(await counts('Pescatarian')).toEqual([1, 3]);
    expect(await counts('Dairy-free')).toEqual([2, 3]);
    expect(await counts('Gluten-free')).toEqual([3, 3]);
    expect(await counts('Beef')).toEqual([1, 1]);
  });

  it('answer for each other by what the tag began as, whatever it is called now', async () => {
    await dishes();
    const vegetarian = await tagNamed('Vegetarian');
    await t.api('PATCH', `/tags/${vegetarian.id}`, { name: 'No meat' });
    expect(await found(`tag=${vegetarian.id}`)).toEqual(['Cranberry relish', 'Potato gratin']);
    // A diet the household adds answers only for itself.
    const made = Tag.parse(
      (await t.api('POST', '/tags', { group: 'free', name: 'Nut-free' })).body,
    );
    expect(await found(`tag=${made.id}`)).toEqual([]);
  });
});

describe('dishes given tags before there were diets (pnpm db:assign-tags)', () => {
  const BEFORE = '2020-01-01T00:00:00.000Z';

  it('lists them with the diets each would get, and adds those once', async () => {
    t = await createTestServer();
    const chicken = await tagNamed('Chicken');
    const dairyFree = await tagNamed('Dairy-free');
    const soup = t.make.dish({
      name: 'Chicken noodle soup',
      recipe: withIngredients('1 whole chicken', '8 ounces noodles', '3 carrots'),
      tagsAssignedAt: BEFORE,
    });
    t.db.insert(dishTag).values({ dishId: soup.id, tagId: chicken.id }).run();
    const relish = t.make.dish({
      name: 'Cranberry relish',
      recipe: withIngredients('1 pound cranberries', '2 cups sugar', '1 orange'),
      tagsAssignedAt: BEFORE,
    });
    // Dairy-free was there before diets: one given by hand is not given twice.
    const stew = t.make.dish({
      name: 'Beef stew',
      recipe: withIngredients('2 pounds beef chuck', '1 quart beef stock', '3 carrots'),
      tagsAssignedAt: BEFORE,
    });
    t.db.insert(dishTag).values({ dishId: stew.id, tagId: dairyFree.id }).run();
    const toast = t.make.dish({ name: 'Toast', tagsAssignedAt: BEFORE });
    // Not these: one never given tags (the other list's), and one added since the
    // list gained its diets (the test's clock is otherwise before the list was made).
    t.make.dish({ name: 'Lamb kofta' });
    t.clock.now = new Date('2029-01-01T00:00:00.000Z');
    await addDish({ name: 'Potato gratin' });

    const listed = dishesBeforeDiets(t.db);
    expect(listed.map((d) => [d.name, d.tags.map((x) => x.name)])).toEqual([
      ['Beef stew', []],
      ['Chicken noodle soup', ['Dairy-free']],
      ['Cranberry relish', ['Vegan', 'Gluten-free']],
      ['Toast', []],
    ]);
    expect(unassignedDishes(t.db).map((d) => d.name)).toEqual(['Lamb kofta']);

    for (const d of listed)
      expect(assignDietsIfBefore(t.db, d.id, '2030-01-01T00:00:00.000Z')).toBe(true);
    const tagsOf = async (id: string) =>
      names(Dish.parse((await t.api('GET', `/dishes/${id}`)).body));
    // What a dish had is kept, and its diets added.
    expect(await tagsOf(soup.id)).toEqual(['Chicken', 'Dairy-free']);
    expect(await tagsOf(relish.id)).toEqual(['Vegan', 'Gluten-free']);
    expect(await tagsOf(stew.id)).toEqual(['Dairy-free']);
    expect(await tagsOf(toast.id)).toEqual([]);

    // Done once: a diet the household takes off afterwards stays off.
    await t.api('PATCH', `/dishes/${relish.id}`, { tagIds: [] });
    expect(dishesBeforeDiets(t.db)).toEqual([]);
    expect(assignDietsIfBefore(t.db, relish.id, '2031-01-01T00:00:00.000Z')).toBe(false);
    expect(await tagsOf(relish.id)).toEqual([]);
  });
});

describe('dishes given tags before Gluten-free was read from the ingredients (pnpm db:assign-tags)', () => {
  it('lists them, and adds that one tag once, whatever else the rules would give', async () => {
    t = await createTestServer();
    const glutenFree = await tagNamed('Gluten-free');
    // As migration 0013 leaves it: the tag marked as made when the rule arrived.
    t.db
      .update(tag)
      .set({ createdAt: '2031-01-01T00:00:00.000Z' })
      .where(eq(tag.id, glutenFree.id))
      .run();
    const SINCE_DIETS = '2030-06-01T00:00:00.000Z';
    // Given its diets already, and the household has taken Vegan off since.
    const relish = t.make.dish({
      name: 'Cranberry relish',
      recipe: withIngredients('1 pound cranberries', '2 cups sugar', '1 orange'),
      tagsAssignedAt: SINCE_DIETS,
    });
    const pie = t.make.dish({
      name: 'Apple pie',
      recipe: withIngredients('2 cups flour', '6 apples', '1 cup sugar'),
      tagsAssignedAt: SINCE_DIETS,
    });
    // One that has it by hand is not given it twice.
    const gratin = t.make.dish({
      name: 'Potato gratin',
      recipe: withIngredients('4 pounds potatoes', '2 cups heavy cream', '2 cloves garlic'),
      tagsAssignedAt: SINCE_DIETS,
    });
    t.db.insert(dishTag).values({ dishId: gratin.id, tagId: glutenFree.id }).run();
    // Not these: one from before there were diets (the other list's, which gets every
    // diet), and one given its tags since the rule arrived.
    t.make.dish({
      name: 'Lemon salmon',
      recipe: withIngredients('2 salmon fillets', '1 lemon', '1 tablespoon olive oil'),
      tagsAssignedAt: '2020-01-01T00:00:00.000Z',
    });
    t.make.dish({
      name: 'Rice and peas',
      recipe: withIngredients('2 cups rice', '1 cup peas', '1 onion'),
      tagsAssignedAt: '2031-06-01T00:00:00.000Z',
    });

    const listed = dishesBeforeDiets(t.db, 'gluten-free');
    expect(listed.map((d) => [d.name, d.tags.map((x) => x.name)])).toEqual([
      ['Apple pie', []],
      ['Cranberry relish', ['Gluten-free']],
      ['Potato gratin', []],
    ]);
    expect(
      dishesBeforeDiets(t.db, 'diets').map((d) => [d.name, d.tags.map((x) => x.name)]),
    ).toEqual([['Lemon salmon', ['Pescatarian', 'Dairy-free', 'Gluten-free']]]);

    for (const d of listed)
      expect(assignDietsIfBefore(t.db, d.id, '2032-01-01T00:00:00.000Z')).toBe(true);
    const tagsOf = async (id: string) =>
      names(Dish.parse((await t.api('GET', `/dishes/${id}`)).body));
    // Vegan, which the household took off, is not put back.
    expect(await tagsOf(relish.id)).toEqual(['Gluten-free']);
    expect(await tagsOf(pie.id)).toEqual([]);
    expect(await tagsOf(gratin.id)).toEqual(['Gluten-free']);

    // Done once: taken off afterwards, it stays off.
    await t.api('PATCH', `/dishes/${relish.id}`, { tagIds: [] });
    expect(dishesBeforeDiets(t.db, 'gluten-free')).toEqual([]);
    expect(assignDietsIfBefore(t.db, relish.id, '2033-01-01T00:00:00.000Z')).toBe(false);
    expect(await tagsOf(relish.id)).toEqual([]);
  });
});

describe('dishes added before tags (pnpm db:assign-tags)', () => {
  it('lists the dishes never given tags and gives each its tags once', async () => {
    t = await createTestServer();
    const old = t.make.dish({ name: 'Chicken noodle soup' });
    const plain = t.make.dish({ name: 'Toast' });
    const archived = t.make.dish({ name: 'Beef tacos', archivedAt: '2026-11-01T00:00:00.000Z' });
    const added = await addDish({ name: 'Lamb kofta' });

    const listed = unassignedDishes(t.db);
    expect(listed.map((d) => [d.name, d.archived, d.tags.map((x) => x.name)])).toEqual([
      ['Beef tacos', true, ['Beef', 'Tacos']],
      ['Chicken noodle soup', false, ['Chicken', 'Soup or stew']],
      ['Toast', false, []],
    ]);
    // Listing changed nothing.
    expect(t.db.select().from(dishTag).all()).toHaveLength(1);

    for (const d of listed) expect(assignIfUnassigned(t.db, d.id, 'now')).toBe(true);
    const tagsOf = async (id: string) =>
      names(Dish.parse((await t.api('GET', `/dishes/${id}`)).body));
    expect(await tagsOf(old.id)).toEqual(['Chicken', 'Soup or stew']);
    expect(await tagsOf(archived.id)).toEqual(['Beef', 'Tacos']);
    expect(await tagsOf(plain.id)).toEqual([]);
    expect(await tagsOf(added.id)).toEqual(['Lamb']);

    // Done once: a dish with no tag to give is not listed again either.
    expect(unassignedDishes(t.db)).toEqual([]);
    expect(assignIfUnassigned(t.db, old.id, 'later')).toBe(false);
    expect(t.db.select().from(dish).where(eq(dish.id, old.id)).get()!.tagsAssignedAt).toBe('now');
  });

  it('keeps a tag given by hand in the meantime, and leaves a dish saved with tags alone', async () => {
    t = await createTestServer();
    const old = t.make.dish({ name: 'Chicken noodle soup' });
    const kids = await tagNamed("Kids' pick");
    // Edited in the app without touching its tags: still never given any.
    await t.api('PATCH', `/dishes/${old.id}`, { notes: 'Double it.' });
    expect(unassignedDishes(t.db).map((d) => d.name)).toEqual(['Chicken noodle soup']);
    // Given one by hand on the form: the app's are added to it.
    await t.api('PATCH', `/dishes/${old.id}`, { tagIds: [kids.id] });
    expect(assignIfUnassigned(t.db, old.id, 'now')).toBe(true);
    expect(names(Dish.parse((await t.api('GET', `/dishes/${old.id}`)).body))).toEqual([
      'Chicken',
      'Soup or stew',
      "Kids' pick",
    ]);
  });
});
