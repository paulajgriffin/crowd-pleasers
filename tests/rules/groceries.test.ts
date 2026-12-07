/** The grocery list (design section 5, Grocery list, and 6.11). */
import { describe, expect, it } from 'vitest';
import {
  formatMultiplier,
  formatQuantity,
  groceryList,
  lineSources,
  readIngredient,
  shopSection,
  type GroceryDishInput,
} from '../../src/shared/groceries';

function read(line: string) {
  const r = readIngredient(line);
  if (!r) return null;
  return {
    amount: r.amount,
    unit: r.unit ? (r.unit.kind === 'measure' ? r.unit.measure : r.unit.key) : null,
    size: r.size,
    food: r.food,
  };
}

let seq = 0;
function dish(name: string, ingredients: string[], multiplier = 1): GroceryDishInput {
  seq += 1;
  return { cookId: `c-${seq}`, dishId: `d-${name}`, dishName: name, multiplier, ingredients };
}

/** Every line's text, section by section. */
function texts(dishes: GroceryDishInput[]) {
  return Object.fromEntries(groceryList(dishes).map((s) => [s.key, s.lines.map((l) => l.text)]));
}

describe('reading an ingredient line', () => {
  it('reads amount, unit and food, dropping preparation after the comma', () => {
    expect(read('1 large onion, chopped')).toEqual({
      amount: 1,
      unit: null,
      size: null,
      food: 'onion',
    });
    expect(read('6 tablespoons butter, melted')).toMatchObject({
      amount: 6,
      unit: 'us-volume',
      food: 'butter',
    });
    expect(read('1 ounce Parmesan, grated')).toMatchObject({ unit: 'us-weight', food: 'Parmesan' });
    expect(read('500 g chicken thighs')).toMatchObject({
      amount: 500,
      unit: 'metric-weight',
      food: 'chicken thighs',
    });
    expect(read('2 cups of flour')).toMatchObject({ amount: 2, food: 'flour' });
  });

  it('reads fractions, mixed numbers and ranges, using the larger end', () => {
    expect(read('1 1/2 cups arborio rice')?.amount).toBe(1.5);
    expect(read('1½ cups milk')?.amount).toBe(1.5);
    expect(read('½ cup sour cream')?.amount).toBe(0.5);
    expect(read('2-3 cloves garlic')).toMatchObject({ amount: 3, unit: 'clove', food: 'garlic' });
    expect(read('2 to 3 tablespoons olive oil')?.amount).toBe(3);
    expect(read('0.5 kg potatoes')).toMatchObject({ amount: 0.5, unit: 'metric-weight' });
  });

  it('keeps a size in brackets with a counted unit', () => {
    expect(read('1 (14-ounce) can coconut milk')).toEqual({
      amount: 1,
      unit: 'can',
      size: '14-ounce',
      food: 'coconut milk',
    });
    expect(read('2 15-oz cans black beans, drained')).toMatchObject({
      amount: 2,
      unit: 'can',
      size: '15-ounce',
      food: 'black beans',
    });
    expect(read('1 bundle (3 to 4 ounces or 85 to 115 grams) scallions')).toMatchObject({
      unit: 'bunch',
      size: null,
      food: 'scallions',
    });
    // A container keeps the words that say what is in it.
    expect(read('1 (28-ounce) can crushed tomatoes')?.food).toBe('crushed tomatoes');
  });

  it('reads the real recipes the household has', () => {
    expect(read('2 pounds bone-in, skin-on chicken thighs (4 to 6 thighs)')).toMatchObject({
      amount: 2,
      food: 'chicken thighs',
    });
    expect(read('2 medium cloves garlic, minced')).toMatchObject({ unit: 'clove', food: 'garlic' });
    expect(read('½ cup/120 milliliters plain full-fat yogurt')).toMatchObject({
      amount: 0.5,
      unit: 'us-volume',
      food: 'plain full-fat yogurt',
    });
    expect(read('¼ cup plus 2 tablespoons/45 grams all-purpose flour')?.amount).toBe(0.375);
    expect(read('Heaped 1/4 teaspoon ground ginger')).toMatchObject({ amount: 0.25 });
    expect(read('Half of one 8-ounce (225g) yellow onion, finely minced')).toMatchObject({
      amount: 0.5,
      food: 'yellow onion',
    });
    expect(
      read('1 cup Mexican crema or crème fraîche (or make your own crema, see Note)')?.food,
    ).toBe('Mexican crema or crème fraîche');
    expect(read('1 or 2 (15-ounce) can(s) beans, such as black')).toMatchObject({
      amount: 2,
      unit: 'can',
      size: '15-ounce',
      food: 'beans',
    });
    expect(read('Handful fresh basil')).toMatchObject({ amount: 1, unit: 'handful' });
    expect(readIngredient('410 grams/about 1¾ cups plus 1½ teaspoons warm water')).toBeNull();
    expect(readIngredient('(optional)')).toBeNull();
  });

  it('drops a measure in brackets after a unit', () => {
    expect(read('1 cup (240 ml) whole milk')).toMatchObject({ amount: 1, food: 'whole milk' });
  });

  it('moves a trailing clove or stalk into the unit', () => {
    expect(read('2 garlic cloves, minced')).toMatchObject({ unit: 'clove', food: 'garlic' });
    expect(read('3 celery stalks')).toMatchObject({ unit: 'stalk', food: 'celery' });
    expect(read('4 whole cloves')).toMatchObject({ unit: null, food: 'whole cloves' });
  });

  it('reads lines with no amount as the food alone', () => {
    expect(read('Kosher salt')).toEqual({
      amount: null,
      unit: null,
      size: null,
      food: 'Kosher salt',
    });
    expect(read('Salt and pepper to taste')?.food).toBe('Salt and pepper');
    expect(read('Olive oil, for drizzling')?.food).toBe('Olive oil');
    expect(read('a pinch of salt')).toMatchObject({ amount: null, food: 'salt' });
    expect(read('Freshly ground black pepper')?.food).toBe('black pepper');
  });

  it('counts a stick of butter as 8 tablespoons', () => {
    const r = readIngredient('1 stick butter, softened');
    expect(r?.unit).toEqual({ kind: 'measure', measure: 'us-volume', factor: 24 });
  });

  it('leaves out headings and water', () => {
    expect(readIngredient('For the crust:')).toBeNull();
    expect(readIngredient('1 cup warm water')).toBeNull();
    expect(readIngredient('Water')).toBeNull();
    expect(readIngredient('ice water')).toBeNull();
    expect(readIngredient('1 cup coconut water')).not.toBeNull();
  });

  it('keeps a line it cannot read as its whole text', () => {
    expect(read('Something unusual')?.food).toBe('Something unusual');
  });
});

describe('shop sections', () => {
  const cases: [string, string][] = [
    ['onion', 'produce'],
    ['shallot', 'produce'],
    ['eggplant', 'produce'],
    ['fresh basil', 'produce'],
    ['lemon juice', 'produce'],
    ['chicken thighs', 'meat'],
    ['ground beef', 'meat'],
    ['chicken stock', 'pantry'],
    ['cream cheese', 'dairy'],
    ['sour cream', 'dairy'],
    ['eggs', 'dairy'],
    ['Parmesan', 'dairy'],
    ['unsalted butter', 'dairy'],
    ['peanut butter', 'pantry'],
    ['coconut milk', 'pantry'],
    ['hamburger buns', 'bakery'],
    ['bread flour', 'pantry'],
    ['dried black beans', 'pantry'],
    ['arborio rice', 'pantry'],
    ['extra-virgin olive oil', 'pantry'],
    ['graham cracker crumbs', 'pantry'],
    ['red wine vinegar', 'pantry'],
    ['cumin seeds', 'spices'],
    ['ground cumin', 'spices'],
    ['ground ginger', 'spices'],
    ['black pepper', 'spices'],
    ['red pepper flakes', 'spices'],
    ['Kosher salt', 'spices'],
    ['dried thyme', 'spices'],
    ['dried rosemary', 'spices'],
    ['dried cranberries', 'pantry'],
    ['red bell pepper', 'produce'],
    ['jalapeño', 'produce'],
    ['crème fraîche', 'dairy'],
    ['frozen peas', 'frozen'],
    ['dry white wine', 'drinks'],
    ['zest of 1 lemon', 'produce'],
    ['xanthan gum', 'other'],
  ];
  it.each(cases)('puts %s in %s', (food, section) => {
    expect(shopSection(food)).toBe(section);
  });

  it('puts a can or jar on the Pantry shelf', () => {
    const r = readIngredient('1 (28-ounce) can whole tomatoes')!;
    expect(shopSection(r.food, r.unit)).toBe('pantry');
  });
});

describe('numbers', () => {
  it('shows eighths and thirds, never rounding to nothing', () => {
    expect(formatQuantity(1.5)).toBe('1½');
    expect(formatQuantity(0.625)).toBe('⅝');
    expect(formatQuantity(1 / 3)).toBe('⅓');
    expect(formatQuantity(2.98)).toBe('3');
    expect(formatQuantity(0.01)).toBe('⅛');
    expect(formatQuantity(4)).toBe('4');
  });

  it('names the multipliers', () => {
    expect([0, 0.5, 1, 1.5, 2].map(formatMultiplier)).toEqual(['Skip', '×½', '×1', '×1½', '×2']);
  });
});

describe('the list', () => {
  it('adds up like foods and names the dishes that use them', () => {
    const list = groceryList([
      dish('Black bean soup', ['1 large onion, chopped', '2 tablespoons olive oil']),
      dish('Chili', ['2 onions, diced', '1/4 cup olive oil']),
    ]);
    const onions = list.flatMap((s) => s.lines).find((l) => l.key === 'onion')!;
    expect(onions.text).toBe('3 onions');
    expect(onions.dishes.map((d) => d.name)).toEqual(['Black bean soup', 'Chili']);
    const oil = list.flatMap((s) => s.lines).find((l) => l.key === 'olive oil')!;
    expect(oil.text).toBe('⅜ cup olive oil');
  });

  it('converts within a measure and shows the largest readable unit', () => {
    expect(
      texts([
        dish('Risotto', ['2 tablespoons butter']),
        dish('Cheesecake', ['6 tablespoons butter, melted', '1/2 cup butter']),
      ]).dairy,
    ).toEqual(['1 cup butter']);
    expect(
      texts([dish('A', ['12 ounces ground beef']), dish('B', ['1 pound ground beef'])]).meat,
    ).toEqual(['1¾ lb ground beef']);
    expect(texts([dish('A', ['600 g flour']), dish('B', ['500 g flour'])]).pantry).toEqual([
      '1.1 kg flour',
    ]);
    expect(texts([dish('A', ['1 teaspoon cumin seeds'])]).spices).toEqual(['1 tsp cumin seeds']);
  });

  it('shows amounts that cannot be added side by side', () => {
    expect(
      texts([dish('A', ['1 pound chicken thighs']), dish('B', ['2 chicken thighs'])]).meat,
    ).toEqual(['1 lb + 2 chicken thighs']);
    expect(texts([dish('A', ['1 cup milk']), dish('B', ['250 ml milk'])]).dairy).toEqual([
      '1 cup + 250 ml milk',
    ]);
  });

  it('multiplies each dish before adding, and leaves out a skipped dish', () => {
    expect(
      texts([
        dish('Soup', ['1 onion'], 2),
        dish('Galette', ['1 onion'], 0.5),
        dish('Skipped', ['5 onions'], 0),
      ]).produce,
    ).toEqual(['2½ onions']);
    expect(texts([dish('Soup', ['1 (14-ounce) can coconut milk'], 3)]).pantry).toEqual([
      '3 14-ounce cans coconut milk',
    ]);
  });

  it('joins a line with no amount to the same food without adding to it', () => {
    const t = texts([dish('A', ['Kosher salt']), dish('B', ['1 teaspoon kosher salt'])]);
    expect(t.spices).toEqual(['1 tsp Kosher salt']);
    expect(texts([dish('A', ['Kosher salt'])]).spices).toEqual(['Kosher salt']);
  });

  it('keeps a can apart from the loose food', () => {
    expect(
      texts([dish('A', ['3 tomatoes']), dish('B', ['1 (28-ounce) can crushed tomatoes'])]),
    ).toEqual({ produce: ['3 tomatoes'], pantry: ['1 28-ounce can crushed tomatoes'] });
  });

  it('counts a dish on two days twice but names it once', () => {
    const soup = ['1 onion'];
    const list = groceryList([
      { ...dish('Soup', soup), cookId: 'c-mon', dishId: 'd-soup' },
      { ...dish('Soup', soup), cookId: 'c-thu', dishId: 'd-soup' },
    ]);
    expect(list[0]!.lines[0]!.text).toBe('2 onions');
    expect(list[0]!.lines[0]!.dishes).toEqual([{ dishId: 'd-soup', name: 'Soup', amount: '2' }]);
  });

  it('orders sections as the shop does and lines alphabetically, leaving out empty sections', () => {
    const list = groceryList([
      dish('A', ['1 cup sugar', '2 eggs', '1 shallot', '1 carrot', 'Salt']),
    ]);
    expect(list.map((s) => s.key)).toEqual(['produce', 'dairy', 'pantry', 'spices']);
    expect(list[0]!.lines.map((l) => l.text)).toEqual(['1 carrot', '1 shallot']);
  });

  it('changes a tick key with the amount, not the line key', () => {
    const one = groceryList([dish('A', ['1 onion'])])[0]!.lines[0]!;
    const two = groceryList([dish('A', ['2 onions'])])[0]!.lines[0]!;
    expect(one.key).toBe(two.key);
    expect(one.tickKey).not.toBe(two.tickKey);
  });
});

describe('items added by hand', () => {
  const added = (...texts: string[]) => texts.map((text, i) => ({ id: `a-${i}`, text }));
  const all = (list: ReturnType<typeof groceryList>) => list.flatMap((s) => s.lines);

  it('are read like ingredient lines and put in their shop section', () => {
    const list = groceryList([], added('2 lb apples', 'paper towels', 'Milk'));
    expect(list.map((s) => [s.key, s.lines.map((l) => l.text)])).toEqual([
      ['produce', ['2 lb apples']],
      ['dairy', ['Milk']],
      ['other', ['Paper towels']],
    ]);
    expect(all(list).map((l) => l.added)).toEqual([['a-0'], ['a-2'], ['a-1']]);
  });

  it("join the recipes' line of the same food, adding to it but never multiplied", () => {
    const list = groceryList([dish('Soup', ['1 onion'], 2)], added('2 onions'));
    const onions = all(list)[0]!;
    expect(onions.text).toBe('4 onions');
    expect(onions.dishes.map((d) => d.name)).toEqual(['Soup']);
    expect(onions.added).toEqual(['a-0']);
  });

  it('keep what the recipes would leave out', () => {
    expect(
      all(groceryList([], added('Sparkling water', 'water', 'Snacks:'))).map((l) => l.text),
    ).toEqual(['Sparkling water', 'Snacks:', 'Water']);
    expect(groceryList([], added('  '))).toEqual([]);
  });

  it('are listed even with no dishes', () => {
    expect(groceryList([dish('Skipped', ['1 onion'], 0)], added('bread'))[0]!.lines[0]!.text).toBe(
      'Bread',
    );
  });
});

describe('a line dragged to another section', () => {
  it('is in that section, by its food, whatever the amount or where it comes from', () => {
    const list = groceryList(
      [dish('Pudding', ['1 tablespoon tapioca starch']), dish('Soup', ['2 onions'])],
      [{ id: 'a-1', text: 'tapioca starch' }],
      { 'tapioca starch': 'pantry', onion: 'other' },
    );
    const where = Object.fromEntries(list.flatMap((s) => s.lines.map((l) => [l.text, s.key])));
    expect(where).toEqual({ '1 tbsp tapioca starch': 'pantry', '2 onions': 'other' });
    const onions = list.flatMap((s) => s.lines).find((l) => l.key === 'onion')!;
    expect([onions.section, onions.listedSection]).toEqual(['other', 'produce']);
  });
});

describe("each dish's own amount", () => {
  const find = (list: ReturnType<typeof groceryList>, key: string) =>
    list.flatMap((s) => s.lines).find((l) => l.key === key)!;

  it('is shown beside the dish, after its multiplier, in readable units', () => {
    const list = groceryList([
      dish('Risotto', ['2 tablespoons butter']),
      dish('Cheesecake', ['6 tablespoons butter, melted', '1/2 cup butter'], 1),
      dish('Soup', ['1 large onion'], 2),
      dish('Burgers', ['1 onion', 'Kosher salt']),
      dish('Fries', ['Kosher salt']),
    ]);
    expect(find(list, 'butter').text).toBe('1 cup butter');
    expect(lineSources(find(list, 'butter'))).toBe('Risotto (2 tbsp) · Cheesecake (⅞ cup)');
    expect(lineSources(find(list, 'onion'))).toBe('Soup (2) · Burgers (1)');
    // No amount: the dish alone.
    expect(lineSources(find(list, 'kosher salt'))).toBe('Burgers · Fries');
  });

  it('names what was added by hand, with its amount', () => {
    const list = groceryList(
      [dish('Soup', ['1 onion'])],
      [
        { id: 'a-1', text: '2 onions' },
        { id: 'a-2', text: 'milk' },
      ],
    );
    expect(lineSources(find(list, 'onion'))).toBe('Soup (1) · Added (2)');
    expect(lineSources(find(list, 'milk'))).toBe('Added');
  });

  it('keeps amounts that cannot be added side by side', () => {
    const list = groceryList([dish('Stew', ['1 pound chicken thighs', '2 chicken thighs'])]);
    expect(lineSources(find(list, 'chicken thigh'))).toBe('Stew (1 lb + 2)');
  });
});

describe('negative amounts added by hand', () => {
  const added = (...texts: string[]) => texts.map((text, i) => ({ id: `a-${i}`, text }));
  const all = (list: ReturnType<typeof groceryList>) => list.flatMap((s) => s.lines);

  it("take the amount away from the recipes' line", () => {
    const [onions] = all(groceryList([dish('Soup', ['2 onions'])], added('-1 onion')));
    expect(onions!.text).toBe('1 onion');
    expect(onions!.covered).toBe(false);
    expect(lineSources(onions!)).toBe('Soup (2) · Added (−1)');
  });

  it('take away only from the same measure, converting within it', () => {
    const lines = all(
      groceryList(
        [dish('Cake', ['1 cup milk', '1 cup sugar'])],
        added('-2 tbsp milk', '− 250 g sugar'),
      ),
    );
    expect(lines.map((l) => l.text)).toEqual(['⅞ cup milk', '1 cup sugar']);
  });

  it('leave a line with nothing to buy as covered, not counted, still listed', () => {
    const [onions] = all(groceryList([dish('Soup', ['2 onions'])], added('-3 onions')));
    expect(onions!).toMatchObject({ text: 'Onions: none needed', covered: true, amount: null });
    expect(lineSources(onions!)).toBe('Soup (2) · Added (−3)');
    const [milk] = all(groceryList([], added('-1 cup milk')));
    expect(milk!).toMatchObject({ text: 'Milk: none needed', covered: true });
  });

  it('keep the parts that are still to buy', () => {
    const [thighs] = all(
      groceryList(
        [dish('Stew', ['1 pound chicken thighs', '2 chicken thighs'])],
        added('-2 chicken thighs'),
      ),
    );
    expect(thighs!.text).toBe('1 lb chicken thighs');
    expect(thighs!.covered).toBe(false);
  });

  it('count a minus sign only before a number', () => {
    expect(all(groceryList([], added('-milk')))[0]!.text).toBe('Milk');
    expect(all(groceryList([dish('Soup', ['1 onion'])], added('-½ onion')))[0]!.text).toBe(
      '½ onion',
    );
  });

  it('change the tick key, so a tick does not carry over', () => {
    const before = all(groceryList([dish('Soup', ['2 onions'])]))[0]!;
    const after = all(groceryList([dish('Soup', ['2 onions'])], added('-1 onion')))[0]!;
    expect(after.tickKey).not.toBe(before.tickKey);
  });
});
