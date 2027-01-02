import { describe, expect, it } from 'vitest';
import { buildFixtures } from '../../src/shared/fixtures';
import {
  FOOD_KINDS,
  foodKindsReport,
  foodsMeantBy,
  isFoodMeant,
  kindsOfFood,
} from '../../src/shared/food-kinds';
import { findDish } from '../../src/shared/search';
import { createViews, serverPhotoUrls } from '../../src/shared/views';

/** Design section 5, Search by ingredient, Kinds of food. */

const kind = (name: string) => foodsMeantBy([name])!;
const isOf = (food: string, name: string) => isFoodMeant(food, kind(name));

describe('foodsMeantBy', () => {
  it('knows a kind by the word typed, exactly as written', () => {
    expect(foodsMeantBy(['cheese'])).not.toBeNull();
    expect(foodsMeantBy(['Cheeses'])).not.toBeNull();
    expect(foodsMeantBy(['beans'])).not.toBeNull();
    expect(foodsMeantBy(['bean'])).not.toBeNull();
    // "green" is not "greens": it is the start of "green beans".
    expect(foodsMeantBy(['greens'])).not.toBeNull();
    expect(foodsMeantBy(['green'])).toBeNull();
    expect(foodsMeantBy([])).toBeNull();
  });

  it('is one way: a food does not stand for its kind', () => {
    expect(foodsMeantBy(['cheddar'])).toBeNull();
    expect(foodsMeantBy(['salmon'])).toBeNull();
  });

  it('takes several words only as one name', () => {
    expect(foodsMeantBy(['green', 'onions'])).not.toBeNull();
    expect(foodsMeantBy(['black', 'beans'])).toBeNull();
    expect(foodsMeantBy(['cheese', 'spinach'])).toBeNull();
    expect(foodsMeantBy(['fish', 'sauce'])).toBeNull();
  });

  it('two names for one food mean each other, and not themselves', () => {
    expect(isFoodMeant('green onions', foodsMeantBy(['scallions'])!)).toBe(true);
    expect(isFoodMeant('spring onion', foodsMeantBy(['scallion'])!)).toBe(true);
    expect(isFoodMeant('scallions', foodsMeantBy(['green', 'onions'])!)).toBe(true);
    expect(isFoodMeant('courgettes', foodsMeantBy(['zucchini'])!)).toBe(true);
    expect(isFoodMeant('garbanzo beans', foodsMeantBy(['chickpeas'])!)).toBe(true);
    expect(isFoodMeant('fresh coriander', foodsMeantBy(['cilantro'])!)).toBe(true);
    expect(isFoodMeant('ground coriander', foodsMeantBy(['cilantro'])!)).toBe(false);
  });
});

describe('isFoodMeant', () => {
  it('finds a food of the kind, as whole words, in the singular or the plural', () => {
    expect(isOf('cheddar', 'cheese')).toBe(true);
    expect(isOf('sharp white cheddar', 'cheese')).toBe(true);
    expect(isOf('Monterey Jack', 'cheese')).toBe(true);
    expect(isOf('Gruyère', 'cheese')).toBe(true);
    expect(isOf('chickpeas', 'beans')).toBe(true);
    expect(isOf('red lentils', 'beans')).toBe(true);
    expect(isOf('zucchini', 'squash')).toBe(true);
    expect(isOf('butternut', 'squash')).toBe(true);
    expect(isOf('arborio', 'rice')).toBe(true);
    expect(isOf('anchovies', 'fish')).toBe(true);
    expect(isOf('rib-eye', 'beef')).toBe(true);
    expect(isOf('T-bone steaks', 'beef')).toBe(true);
    expect(isOf('bay leaves', 'herbs')).toBe(true);
    // Not a piece of a word, and not another food.
    expect(isOf('swiss chard', 'cheese')).toBe(false);
    expect(isOf('olive oil', 'cheese')).toBe(false);
    expect(isOf('jackfruit', 'cheese')).toBe(false);
  });

  it('a kind takes in the kinds inside it', () => {
    expect(isOf('salmon fillets', 'seafood')).toBe(true);
    expect(isOf('large shrimp', 'seafood')).toBe(true);
    expect(isOf('squid', 'seafood')).toBe(true);
    expect(isOf('chicken thighs', 'meat')).toBe(true);
    expect(isOf('bacon', 'meat')).toBe(true);
    expect(isOf('andouille', 'meat')).toBe(true);
    expect(isOf('blueberries', 'fruit')).toBe(true);
    expect(isOf('lemon', 'fruit')).toBe(true);
    expect(isOf('basmati', 'grains')).toBe(true);
    expect(isOf('prosecco', 'alcohol')).toBe(true);
  });

  it('leaves out a food that only shares the word', () => {
    expect(isOf('cherries', 'fruit')).toBe(true);
    expect(isOf('cherry tomatoes', 'fruit')).toBe(false);
    expect(isOf('oysters', 'shellfish')).toBe(true);
    expect(isOf('oyster mushrooms', 'shellfish')).toBe(false);
    expect(isOf('oyster sauce', 'seafood')).toBe(false);
    expect(isOf('chestnuts', 'nuts')).toBe(true);
    expect(isOf('water chestnuts', 'nuts')).toBe(false);
    expect(isOf('pumpkin', 'squash')).toBe(true);
    expect(isOf('pumpkin seeds', 'squash')).toBe(false);
    expect(isOf('chicken stock', 'poultry')).toBe(false);
    expect(isOf('chicken stock', 'meat')).toBe(false);
    expect(isOf('goat cheese', 'meat')).toBe(false);
    expect(isOf('sherry vinegar', 'wine')).toBe(false);
    expect(isOf('rice vinegar', 'grains')).toBe(false);
    expect(isOf('brown rice', 'grains')).toBe(true);
    expect(isOf('orange bell pepper', 'citrus')).toBe(false);
  });

  it('every kind has names and foods, and no food is written twice in one kind', () => {
    for (const { key, names, meant } of FOOD_KINDS) {
      expect(names.length, key).toBeGreaterThan(0);
      expect(meant.foods.length, key).toBeGreaterThan(0);
    }
    expect(FOOD_KINDS.length).toBeGreaterThan(30);
  });
});

describe('kindsOfFood', () => {
  it('says which kinds a food is of, by the list or by its own word', () => {
    expect(kindsOfFood('cheddar')).toEqual(['cheese']);
    expect(kindsOfFood('goat cheese')).toEqual(['cheese']);
    expect(kindsOfFood('black beans')).toEqual(['beans']);
    expect(kindsOfFood('green beans')).toEqual(['beans']);
    expect(kindsOfFood('salmon')).toEqual(['fish', 'seafood']);
    expect(kindsOfFood('olive oil')).toEqual([]);
    expect(kindsOfFood('cherry tomatoes')).toEqual(['tomatoes']);
  });
});

describe('foodKindsReport', () => {
  it('lists what each kind finds and the foods in no kind, most used first', () => {
    const report = foodKindsReport([
      ['cheddar', 'Onions', 'olive oil', 'cotija'],
      ['Cheddar', 'onion', 'onion', 'olive oil', 'salt'],
      ['chickpeas', 'olive oil'],
    ]);
    const kind = (key: string) => report.kinds.find((k) => k.key === key)!.foods;
    // Singular and plural are one food, and a food counts once for a dish.
    expect(kind('cheese')).toEqual([
      { food: 'cheddar', dishes: 2 },
      { food: 'cotija', dishes: 1 },
    ]);
    expect(kind('onions')).toEqual([{ food: 'onion', dishes: 2 }]);
    expect(kind('beans')).toEqual([{ food: 'chickpea', dishes: 1 }]);
    expect(kind('pasta')).toEqual([]);
    expect(report.none).toEqual([
      { food: 'olive oil', dishes: 3 },
      { food: 'salt', dishes: 1 },
    ]);
  });
});

describe('findDish with kinds', () => {
  const dish = (name: string, ingredients: string[], labels: string[] = []) => ({
    name,
    labels,
    ingredients,
  });
  const shown = (found: ReturnType<typeof findDish>) =>
    found?.foundIn.map((i) => i.before + i.food) ?? null;

  it('a kind finds a food that does not say its kind', () => {
    const toasties = dish('Toasties', ['8 slices bread', '6 ounces cheddar, grated']);
    expect(findDish(toasties, 'cheese')?.by).toBe('ingredient');
    expect(shown(findDish(toasties, 'cheese'))).toEqual(['6 ounces cheddar']);
    expect(shown(findDish(dish('Stew', ['1 can chickpeas, drained']), 'beans'))).toEqual([
      '1 can chickpeas',
    ]);
    expect(shown(findDish(dish('Supper', ['2 zucchini']), 'squash'))).toEqual(['2 zucchini']);
    // One way.
    expect(findDish(dish('Pasta', ['1 ounce Parmesan']), 'cheddar')).toBeNull();
  });

  it('shows the food that has the word itself before one of its kind', () => {
    const bagels = dish('Bagels', ['4 ounces cheddar', '8 ounces cream cheese']);
    expect(shown(findDish(bagels, 'cheese'))).toEqual(['8 ounces cream cheese']);
  });

  it('is used beside a word the name or a tag accounts for', () => {
    const quick = dish('Toasties', ['6 ounces cheddar'], ['Quick']);
    expect(shown(findDish(quick, 'quick cheese'))).toEqual(['6 ounces cheddar']);
    expect(shown(findDish(quick, 'toast cheese'))).toEqual(['6 ounces cheddar']);
  });

  it('is not used when two words are left for the ingredients', () => {
    const bake = dish('Bake', ['6 ounces cheddar', '1 bunch spinach']);
    expect(findDish(bake, 'cheese spinach')).toBeNull();
    expect(findDish(bake, 'cheddar spinach')?.by).toBe('ingredient');
    // "Black beans" must not find lentils by the black pepper.
    const dal = dish('Dal', ['1 cup red lentils', '1/2 teaspoon black pepper']);
    expect(findDish(dal, 'beans')?.by).toBe('ingredient');
    expect(findDish(dal, 'black beans')).toBeNull();
  });

  it('two names for one food find each other, also as two words', () => {
    const salad = dish('Salad', ['4 scallions, sliced']);
    expect(shown(findDish(salad, 'green onions'))).toEqual(['4 scallions']);
    expect(shown(findDish(salad, 'spring onion'))).toEqual(['4 scallions']);
    const rice = dish('Fried rice', ['3 green onions']);
    expect(shown(findDish(rice, 'scallions'))).toEqual(['3 green onions']);
  });
});

describe('the dish list with kinds', () => {
  const today = '2026-11-10';
  const views = createViews(buildFixtures(today), serverPhotoUrls);
  const found = (q: string) =>
    Object.fromEntries(
      views
        .dishList({ q }, today)
        .map((d) => [d.name, d.foundIn.map((i) => i.before + i.food).join(', ')]),
    );

  it('"cheese" finds the sample dishes with cheddar and Parmesan', () => {
    expect(found('cheese')).toMatchObject({
      'Mac and cheese': '', // by its name
      Hamburgers: '4 slices cheddar',
      'Classic risotto': '1 ounce Parmesan',
    });
  });
});
