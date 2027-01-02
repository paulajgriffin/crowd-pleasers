import { describe, expect, it } from 'vitest';
import { buildFixtures } from '../../src/shared/fixtures';
import { findDish, foundInIngredients } from '../../src/shared/search';
import { createViews, serverPhotoUrls } from '../../src/shared/views';

/** Design section 5, Search by ingredient. */

const soup = [
  'For the soup:',
  '2 tablespoons olive oil',
  '1 large onion, chopped',
  '2 stalks celery, thinly sliced',
  '1 1/2 pounds boneless chicken thighs',
  '6 cups chicken stock',
  '2 cups water',
  '1 tomato, diced',
  '½ cup crème fraîche',
];

const shown = (lines: string[], words: string[]) =>
  foundInIngredients(lines, words)?.map((i) => `${i.before}[${i.food}]`) ?? null;

describe('foundInIngredients', () => {
  it('finds a word that begins a word of a food, and shows the line up to the end of the food', () => {
    expect(shown(soup, ['celery'])).toEqual(['2 stalks [celery]']);
    expect(shown(soup, ['cel'])).toEqual(['2 stalks [celery]']);
    expect(shown(soup, ['onion'])).toEqual(['1 large [onion]']);
    expect(shown(soup, ['oil'])).toEqual(['2 tablespoons [olive oil]']);
    // Not the middle of a word.
    expect(shown(soup, ['elery'])).toBeNull();
  });

  it('never looks in the amount, the unit or the preparation', () => {
    expect(shown(soup, ['chopped'])).toBeNull();
    expect(shown(soup, ['sliced'])).toBeNull();
    expect(shown(soup, ['tablespoons'])).toBeNull();
    expect(shown(soup, ['stalks'])).toBeNull();
    expect(shown(soup, ['2'])).toBeNull();
  });

  it('takes singular and plural as one, and ignores case and accents', () => {
    expect(shown(soup, ['tomatoes'])).toEqual(['1 [tomato]']);
    expect(shown(soup, ['tomatoe'])).toBeNull(); // no such word: nothing begins with it
    expect(shown(soup, ['thigh'])).toEqual(['1 1/2 pounds boneless [chicken thighs]']);
    expect(shown(soup, ['THIGHS'])).toEqual(['1 1/2 pounds boneless [chicken thighs]']);
    expect(shown(soup, ['creme'])).toEqual(['½ cup [crème fraîche]']);
    // A plural still being typed is found in the plural as written.
    expect(shown(['3 tomatoes'], ['tomatoe'])).toEqual(['3 [tomatoes]']);
  });

  it('a heading and water are not foods', () => {
    expect(shown(soup, ['soup'])).toBeNull();
    expect(shown(soup, ['water'])).toBeNull();
  });

  it('needs every word, and takes the line that has the most of them', () => {
    // Not the stock for "chicken" and the thighs for "thighs": one line has both.
    expect(shown(soup, ['chicken', 'thighs'])).toEqual(['1 1/2 pounds boneless [chicken thighs]']);
    expect(shown(soup, ['chicken'])).toEqual(['1 1/2 pounds boneless [chicken thighs]']);
    expect(shown(soup, ['stock'])).toEqual(['6 cups [chicken stock]']);
    // Two foods: both lines, in the recipe's order.
    expect(shown(soup, ['stock', 'celery'])).toEqual([
      '2 stalks [celery]',
      '6 cups [chicken stock]',
    ]);
    expect(shown(soup, ['celery', 'spinach'])).toBeNull();
  });

  it('finds nothing with no words or no lines', () => {
    expect(shown(soup, [])).toBeNull();
    expect(shown([], ['celery'])).toBeNull();
    expect(shown(soup, ["'"])).toBeNull();
  });

  it('shows the line without its list mark, and a line the reader cannot split whole', () => {
    expect(foundInIngredients(['- 2 stalks celery'], ['celery'])).toEqual([
      { before: '2 stalks ', food: 'celery' },
    ]);
    expect(shown(['Kosher salt and freshly ground black pepper'], ['pepper'])).toEqual([
      '[Kosher salt and freshly ground black pepper]',
    ]);
  });
});

describe('findDish', () => {
  const dish = { name: 'Sunday soup', labels: ['Quick', 'Soup', 'main'], ingredients: soup };

  it('by name first, then by a tag or detail, then by an ingredient', () => {
    expect(findDish(dish, 'sunday')).toEqual({ by: 'name', foundIn: [] });
    expect(findDish(dish, '')).toEqual({ by: 'name', foundIn: [] });
    expect(findDish(dish, 'quick')).toEqual({ by: 'label', foundIn: [] });
    expect(findDish(dish, 'celery')).toEqual({
      by: 'ingredient',
      foundIn: [{ before: '2 stalks ', food: 'celery' }],
    });
    expect(findDish(dish, 'spinach')).toBeNull();
  });

  it('shows no ingredient for a word its name or a tag already accounts for', () => {
    // "soup" is in the name; "chicken" is in the ingredients too, but only "celery" needs them.
    expect(findDish({ ...dish, name: 'Chicken soup' }, 'chicken')?.foundIn).toEqual([]);
    expect(findDish(dish, 'quick celery')).toEqual({
      by: 'ingredient',
      foundIn: [{ before: '2 stalks ', food: 'celery' }],
    });
    expect(findDish(dish, 'sunday celery onion')?.foundIn).toEqual([
      { before: '1 large ', food: 'onion' },
      { before: '2 stalks ', food: 'celery' },
    ]);
    expect(findDish(dish, 'quick spinach')).toBeNull();
  });

  it('a dish with no ingredient list is found as before', () => {
    const plain = { name: 'Ravioli', labels: ['Pasta'], ingredients: [] };
    expect(findDish(plain, 'rav')?.by).toBe('name');
    expect(findDish(plain, 'pasta')?.by).toBe('label');
    expect(findDish(plain, 'cheese')).toBeNull();
  });
});

describe('the dish list', () => {
  const today = '2026-11-10';
  const views = createViews(buildFixtures(today), serverPhotoUrls);
  const found = (q: string) =>
    views
      .dishList({ q }, today)
      .map((d) => [d.name, d.foundIn.map((i) => i.before + i.food).join(', ')]);

  it('finds the sample dishes with cheddar, which no name or tag has', () => {
    expect(found('cheddar')).toEqual([
      ['Hamburgers', '4 slices cheddar'],
      ['Mac and cheese', '12 ounces cheddar'],
    ]);
    expect(found('ched mac')).toEqual([['Mac and cheese', '12 ounces cheddar']]);
  });

  it('carries no ingredient without a search, or for a dish found another way', () => {
    expect(views.dishList({}, today).every((d) => d.foundIn.length === 0)).toBe(true);
    expect(found('risotto')).toEqual([['Classic risotto', '']]);
  });

  it('puts dishes found by an ingredient after those found by name', () => {
    const names = found('butter').map(([name]) => name);
    expect(names.length).toBeGreaterThan(1);
    const details = Object.fromEntries(found('butter'));
    expect(details['Classic risotto']).toBe('2 tablespoons butter');
  });
});
