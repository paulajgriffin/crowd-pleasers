/** Tags (design section 5, Tags): the starter list, how the app picks, and finding dishes. */
import { describe, expect, it } from 'vitest';
import { isoDuration } from '../../src/shared/details';
import {
  assignedTagKeys,
  assignTags,
  byTagOrder,
  foundBy,
  isAutoTag,
  meantBy,
  nextTagPosition,
  passesFilter,
  STARTER_TAGS,
  starterKeyFor,
  starterTagRows,
  TAG_GROUP_LABELS,
} from '../../src/shared/tags';
import { TAG_GROUPS, TAG_NAME_MAX, type Recipe } from '../../src/shared/types';

const recipe = (over: Record<string, unknown>): Recipe =>
  ({ '@context': 'https://schema.org', '@type': 'Recipe', ...over }) as Recipe;
const keys = (name: string, r: Recipe | null = null) => assignedTagKeys({ name, recipe: r });
const timed = (total?: number, handsOn?: number) =>
  recipe({
    ...(total === undefined ? {} : { totalTime: isoDuration(total) }),
    ...(handsOn === undefined ? {} : { prepTime: isoDuration(handsOn) }),
  });

describe('the starter list', () => {
  it('has a tag in every group, each key and name once, each name short enough', () => {
    expect(new Set(STARTER_TAGS.map((t) => t.group))).toEqual(new Set(TAG_GROUPS));
    expect(new Set(STARTER_TAGS.map((t) => t.key)).size).toBe(STARTER_TAGS.length);
    expect(new Set(STARTER_TAGS.map((t) => t.name.toLowerCase())).size).toBe(STARTER_TAGS.length);
    for (const t of STARTER_TAGS) expect(t.name.length).toBeLessThanOrEqual(TAG_NAME_MAX);
    expect(Object.keys(TAG_GROUP_LABELS)).toEqual([...TAG_GROUPS]);
  });

  it('gives by hand only Summer and the household’s own marks', () => {
    const byHand = STARTER_TAGS.filter((t) => !t.auto).map((t) => t.name);
    expect(byHand).toEqual([
      'Summer',
      "Kids' pick",
      'Company-worthy',
      'Freezes well',
      'Make-ahead',
      'Sick-day food',
    ]);
    expect(isAutoTag('chicken')).toBe(true);
    expect(isAutoTag('dairy-free')).toBe(true);
    expect(isAutoTag('summer')).toBe(false);
    expect(isAutoTag(null)).toBe(false);
    expect(isAutoTag('made-up')).toBe(false);
  });

  it('becomes rows in order, each group counted from the top', () => {
    const rows = starterTagRows('h', (t) => `tag-${t.key}`, 'now');
    expect(rows).toHaveLength(STARTER_TAGS.length);
    expect(rows[0]).toEqual({
      id: 'tag-chicken',
      householdId: 'h',
      group: 'main',
      name: 'Chicken',
      key: 'chicken',
      position: 0,
      createdAt: 'now',
    });
    const soup = rows.find((r) => r.key === 'soup')!;
    expect([soup.group, soup.position]).toEqual(['kind', 0]);
    expect(nextTagPosition(rows, 'free')).toBe(5);
    expect([...rows].reverse().sort(byTagOrder)).toEqual(rows);
  });

  it('knows a starter tag by its name in its own group only', () => {
    expect(starterKeyFor('main', '  chicken ')).toBe('chicken');
    expect(starterKeyFor('kind', 'Chicken')).toBeNull();
    expect(starterKeyFor('ours', 'Leftover-friendly')).toBeNull();
  });
});

describe('the main ingredient', () => {
  it.each([
    ['Grilled chicken thighs', ['chicken']],
    ['Murgh Makhani (Indian Butter Chicken)', ['chicken', 'curry']],
    ['Spatchcocked roast turkey', ['turkey', 'thanksgiving']],
    ['Lamb and Eggplant Pide', ['lamb', 'pizza']],
    ['Fish tacos', ['fish', 'tacos']],
    ['Shrimp scampi', ['fish']],
    ['Shakshuka', ['eggs']],
    ['Red lentil dal', ['beans', 'curry']],
    ['Crispy tofu bowls', ['tofu']],
    ['Braised short ribs', ['beef']],
  ])('%s', (name, expected) => {
    expect(keys(name)).toEqual(expected);
  });

  it('reads the dish before " with ", then the whole name', () => {
    expect(keys('Chicken with broccoli')).toEqual(['chicken']);
    expect(keys('Salmon with lentils')).toEqual(['fish']);
    expect(keys('Crispy Halloumi With Tomatoes and White Beans')).toEqual(['beans']);
    expect(keys('Rotisserie chicken with roasted veggies')).toEqual(['chicken']);
  });

  it('takes a shape for its usual meat unless the name says another', () => {
    expect(keys('Meatball subs')).toEqual(['beef', 'sandwich']);
    expect(keys('Hamburgers')).toEqual(['beef', 'sandwich']);
    expect(keys('Sheet-pan gnocchi with sausage')).toEqual(['pork', 'pasta']);
    expect(keys('Chicken sausages')).toEqual(['chicken']);
    expect(keys('Turkey meatballs')).toEqual(['turkey']);
    expect(keys('Salmon burgers')).toEqual(['fish', 'sandwich']);
    expect(keys('Veggie burgers')).toEqual(['vegetables', 'sandwich']);
  });

  it('drops an egg beside a meat', () => {
    expect(keys('Sausage and egg bake')).toEqual(['pork', 'casserole']);
    expect(keys('Ham and eggs')).toEqual(['pork']);
  });

  it('counts green beans as a vegetable and vanilla beans as nothing', () => {
    expect(keys('Blistered green beans')).toEqual(['vegetables']);
    expect(keys('Baked beans (from a can)')).toEqual(['beans']);
    expect(keys('Vanilla bean panna cotta')).toEqual([]);
  });

  it('gives Vegetables only when the dish itself is one, and no meat is named', () => {
    expect(keys('Roast delicata squash')).toEqual(['vegetables']);
    expect(keys('Burst tomato galette with corn and zucchini')).toEqual(['vegetables', 'pizza']);
    expect(keys('Cheesy Potato Gratin')).toEqual(['vegetables', 'casserole']);
    // What comes with the dish is not what it is.
    expect(keys('Simple Lasagna with Hearty Tomato-Meat Sauce')).toEqual(['pasta']);
    expect(keys('Tomato and Sausage Risotto')).toEqual(['pork', 'rice']);
  });

  it('reads the ingredient list when the name gives nothing', () => {
    const lasagna = recipe({
      recipeIngredient: ['1 pound meatloaf mix', '1 onion', '15 lasagna noodles'],
    });
    // (And a diet, which is always from the list: no line of this one names dairy.)
    expect(keys('Simple Lasagna with Hearty Tomato-Meat Sauce', lasagna)).toEqual([
      'beef',
      'pasta',
      'dairy-free',
    ]);
    const thighs = recipe({ recipeIngredient: ['8 chicken thighs', '2 cups chicken stock'] });
    expect(keys('Tuesday special', thighs)).toEqual(['chicken']);
    // Stock is not the meat, and a seasoning meat is not what the dish is.
    const soup = recipe({
      recipeIngredient: ['4 slices bacon', '2 cups chicken stock', '1 can white beans'],
    });
    expect(keys('Tuesday special', soup)).toEqual(['beans', 'dairy-free']);
    // The name wins: its ingredients are not read.
    expect(keys('Roast delicata squash', thighs)).toEqual(['vegetables']);
  });
});

describe('the kind of dish', () => {
  it.each([
    ['Classic risotto', ['rice']],
    ['Lemon pasta', ['pasta']],
    ['Simple salad', ['salad']],
    ['Tuna melts', ['fish', 'sandwich']],
    ['Simple Crispy Pan Pizza', ['pizza']],
    ['Chicken tikka masala', ['chicken', 'curry']],
    ['Black bean soup with toasted cumin seed crema', ['beans', 'soup']],
  ])('%s', (name, expected) => {
    expect(keys(name)).toEqual(expected);
  });

  it('does not call a soup pasta or grains for what is in it', () => {
    expect(keys('Slow-Cooker Beef and Barley Soup')).toEqual(['beef', 'soup']);
    expect(keys('Slow-Cooker Chicken Ramen With Bok Choy and Miso')).toEqual(['chicken', 'soup']);
    expect(keys('Chicken noodle soup')).toEqual(['chicken', 'soup']);
  });
});

describe('a dish that is not a dinner', () => {
  it('gets no main ingredient and no kind of dish', () => {
    expect(keys('Rice pudding')).toEqual([]);
    expect(keys('Pumpkin Bread')).toEqual([]);
    expect(keys('Upside-Down Carrot Cake')).toEqual([]);
    expect(keys('Sourdough Focaccia')).toEqual([]);
    // By its stored course too.
    expect(keys('Corn pudding', recipe({ recipeCategory: 'Dessert' }))).toEqual([]);
  });

  it('is not Vegetables for the pumpkin in its oats', () => {
    expect(keys('Maple Pumpkin Overnight Oats')).toEqual(['ahead']);
    expect(keys('Pumpkin Cinnamon Rolls')).toEqual([]);
  });
});

describe('effort', () => {
  it('is Quick at 30 minutes or less in total', () => {
    expect(keys('Toast', timed(30))).toEqual(['quick']);
    expect(keys('Toast', timed(31))).toEqual([]);
    expect(keys('Toast', timed(undefined, 10))).toEqual([]);
  });

  it('is Hands-off at an hour or more with 20 minutes or less hands-on', () => {
    expect(keys('Toast', timed(60, 20))).toEqual(['hands-off']);
    expect(keys('Toast', timed(59, 20))).toEqual([]);
    expect(keys('Toast', timed(240, 21))).toEqual([]);
    // Without a hands-on time there is nothing to go on.
    expect(keys('Toast', timed(240))).toEqual([]);
  });

  it('is Project at more than an hour hands-on', () => {
    expect(keys('Toast', timed(180, 61))).toEqual(['project']);
    expect(keys('Toast', timed(180, 60))).toEqual([]);
  });

  it('starts the day before when the name says overnight, never from the steps', () => {
    expect(keys('Overnight focaccia')).toEqual(['ahead']);
    expect(keys('Toast', recipe({ recipeInstructions: 'Chill overnight.' }))).toEqual([]);
  });
});

describe('occasion', () => {
  it('is given when the name says so', () => {
    expect(keys('Cranberry sauce')).toEqual(['thanksgiving']);
    expect(keys('Cheese Platter')).toEqual(['party']);
    expect(keys('Christmas pudding')).toEqual(['christmas']);
    expect(keys('Summer rolls')).toEqual([]);
  });
});

describe('assignTags', () => {
  const list = [
    { id: 'a', key: 'chicken' },
    { id: 'b', key: 'soup' },
    { id: 'c', key: 'dairy-free' },
    { id: 'd', key: null },
  ];

  it('gives the household’s tags for the keys, whatever they are called now', () => {
    expect(assignTags({ name: 'Chicken noodle soup', recipe: null }, list)).toEqual(['a', 'b']);
  });

  it('gives nothing that is no longer on the list', () => {
    expect(assignTags({ name: 'Chicken noodle soup', recipe: null }, [list[1]!])).toEqual(['b']);
    expect(assignTags({ name: 'Chicken noodle soup', recipe: null }, [])).toEqual([]);
  });
});

describe('foundBy', () => {
  const labels = [
    'Chicken',
    'Soup or stew',
    'Quick',
    'Gluten-free',
    "Kids' pick",
    'Main',
    'Italian',
  ];

  it('finds by name as search always has', () => {
    expect(foundBy('Classic risotto', [], 'RIS')).toBe('name');
    expect(foundBy('Classic risotto', [], 'sotto')).toBe('name');
    expect(foundBy('Classic risotto', [], '  ')).toBe('name');
    expect(foundBy('Classic risotto', [], 'rav')).toBeNull();
  });

  it('finds by a word that begins a word of a tag or detail', () => {
    expect(foundBy('Tuesday special', labels, 'chicken')).toBe('label');
    expect(foundBy('Tuesday special', labels, 'chick')).toBe('label');
    expect(foundBy('Tuesday special', labels, 'stew')).toBe('label');
    expect(foundBy('Tuesday special', labels, 'gluten')).toBe('label');
    expect(foundBy('Tuesday special', labels, 'kid')).toBe('label');
    // The middle of a word does not count for a tag.
    expect(foundBy('Tuesday special', labels, 'icken')).toBeNull();
  });

  it('needs every word typed, in the name or a tag', () => {
    expect(foundBy('Tuesday special', labels, 'quick chicken')).toBe('label');
    expect(foundBy('Tuesday special', labels, 'italian main')).toBe('label');
    expect(foundBy('Tuesday special', labels, 'tuesday chicken')).toBe('label');
    expect(foundBy('Tuesday special', labels, 'quick beef')).toBeNull();
  });
});

describe('passesFilter', () => {
  const tags: Record<string, { group: 'main' | 'kind' | 'free'; key: string | null }> = {
    chicken: { group: 'main', key: 'chicken' },
    beef: { group: 'main', key: 'beef' },
    soup: { group: 'kind', key: 'soup' },
    dairy: { group: 'free', key: 'dairy-free' },
    vegan: { group: 'free', key: 'vegan' },
    vegetarian: { group: 'free', key: 'vegetarian' },
    pescatarian: { group: 'free', key: 'pescatarian' },
    gluten: { group: 'free', key: 'gluten-free' },
    // The household's own, in the Diet group.
    nuts: { group: 'free', key: null },
  };
  const groupOf = (id: string) => tags[id];
  const dish = {
    tagIds: new Set(['chicken', 'soup', 'dairy']),
    course: 'Main' as const,
    cuisine: ['Italian', 'Sicilian'],
    method: ['Sheet pan'],
  };

  it('passes everything when nothing is switched on', () => {
    expect(passesFilter(dish, {}, groupOf)).toBe(true);
  });

  it('needs any one within a group and all across groups', () => {
    expect(passesFilter(dish, { tags: ['chicken', 'beef'] }, groupOf)).toBe(true);
    expect(passesFilter(dish, { tags: ['beef'] }, groupOf)).toBe(false);
    expect(passesFilter(dish, { tags: ['chicken', 'soup'] }, groupOf)).toBe(true);
    expect(
      passesFilter(
        { ...dish, tagIds: new Set(['chicken']) },
        { tags: ['chicken', 'soup'] },
        groupOf,
      ),
    ).toBe(false);
  });

  it('needs every diet switched on', () => {
    expect(passesFilter(dish, { tags: ['dairy'] }, groupOf)).toBe(true);
    expect(passesFilter(dish, { tags: ['dairy', 'nuts'] }, groupOf)).toBe(false);
    expect(passesFilter(dish, { tags: ['dairy', 'gluten'] }, groupOf)).toBe(false);
  });

  it('lets a stricter diet answer for a looser one, and not the other way', () => {
    const vegan = { ...dish, tagIds: new Set(['vegan']) };
    expect(passesFilter(vegan, { tags: ['vegetarian'] }, groupOf)).toBe(true);
    expect(passesFilter(vegan, { tags: ['pescatarian', 'dairy'] }, groupOf)).toBe(true);
    expect(passesFilter(vegan, { tags: ['gluten'] }, groupOf)).toBe(false);
    expect(passesFilter(vegan, { tags: ['nuts'] }, groupOf)).toBe(false);
    const vegetarian = { ...dish, tagIds: new Set(['vegetarian']) };
    expect(passesFilter(vegetarian, { tags: ['pescatarian'] }, groupOf)).toBe(true);
    expect(passesFilter(vegetarian, { tags: ['vegan'] }, groupOf)).toBe(false);
    expect(passesFilter(vegetarian, { tags: ['dairy'] }, groupOf)).toBe(false);
    const fish = { ...dish, tagIds: new Set(['pescatarian']) };
    expect(passesFilter(fish, { tags: ['vegetarian'] }, groupOf)).toBe(false);
  });

  it('needs one of the courses', () => {
    expect(passesFilter(dish, { courses: ['Side', 'Main'] }, groupOf)).toBe(true);
    expect(passesFilter(dish, { courses: ['Side'] }, groupOf)).toBe(false);
    expect(passesFilter({ ...dish, course: null }, { courses: ['Side'] }, groupOf)).toBe(false);
  });

  it('ignores a tag that is no longer on the list', () => {
    expect(passesFilter(dish, { tags: ['gone'] }, groupOf)).toBe(true);
  });

  it('needs one of the cuisines and one of the methods, ignoring case', () => {
    expect(passesFilter(dish, { cuisines: ['Italian'] }, groupOf)).toBe(true);
    expect(passesFilter(dish, { cuisines: ['mexican', ' sicilian '] }, groupOf)).toBe(true);
    expect(passesFilter(dish, { cuisines: ['Mexican'] }, groupOf)).toBe(false);
    expect(passesFilter(dish, { methods: ['sheet pan'] }, groupOf)).toBe(true);
    expect(passesFilter(dish, { methods: ['Grill'] }, groupOf)).toBe(false);
    expect(passesFilter({ ...dish, cuisine: [] }, { cuisines: ['Italian'] }, groupOf)).toBe(false);
  });

  it('needs all of them across a diet, a cuisine and a tag', () => {
    const chosen = { cuisines: ['Italian'], tags: ['chicken', 'dairy'] };
    expect(passesFilter(dish, chosen, groupOf)).toBe(true);
    expect(passesFilter(dish, { ...chosen, cuisines: ['French'] }, groupOf)).toBe(false);
    expect(passesFilter(dish, { ...chosen, tags: ['beef'] }, groupOf)).toBe(false);
  });
});

describe('meantBy', () => {
  it('is when every word typed begins one of the words', () => {
    expect(meantBy('Vegan', 'veg')).toBe(true);
    expect(meantBy('Vegetables', 'VEG')).toBe(true);
    expect(meantBy('Sheet pan', 'sheet p')).toBe(true);
    expect(meantBy('Sheet pan', 'pan')).toBe(true);
    expect(meantBy('Gluten-free', 'free')).toBe(true);
    expect(meantBy('Gluten-free', 'gluten-free')).toBe(true);
    expect(meantBy('Soup or stew', 'stew soup')).toBe(true);
  });

  it('is not for the middle of a word, other words, or nothing typed', () => {
    expect(meantBy('Vegan', 'gan')).toBe(false);
    expect(meantBy('Sheet pan', 'sheet cake')).toBe(false);
    expect(meantBy('Vegan', '')).toBe(false);
    expect(meantBy('Vegan', '  ')).toBe(false);
  });
});
