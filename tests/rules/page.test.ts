/** What the browser bookmark sends and how the form reads it (design 6.6). */
import { describe, expect, it } from 'vitest';
import { bookmarkAddress, readSentPage } from '../../src/shared/page';

const LINK = 'https://recipes.example.com/potato-gratin';
const hashOf = (page: unknown) => `#page=${encodeURIComponent(JSON.stringify(page))}`;
const recipe = {
  '@type': 'Recipe',
  name: 'Potato Gratin Recipe',
  recipeYield: '6 servings',
  recipeIngredient: ['3 cups cream', '4 pounds potatoes'],
  recipeInstructions: [{ '@type': 'HowToStep', text: 'Bake at 400°F – 100% done when brown.' }],
  author: { '@id': '#cook' },
};

describe('readSentPage', () => {
  it('reads the recipe, its name and image, resolving references between blocks', () => {
    const read = readSentPage(
      hashOf({
        title: 'Potato Gratin - Example Recipes',
        image: '/gratin.jpg',
        data: [
          { '@graph': [{ '@type': 'WebPage' }, recipe] },
          { '@type': 'Person', '@id': '#cook', name: 'Ana' },
        ],
      }),
      LINK,
    )!;
    expect(read.title).toBe('Potato Gratin');
    expect(read.imageUrl).toBe('https://recipes.example.com/gratin.jpg');
    expect(read.recipe).toMatchObject({
      recipeIngredient: ['3 cups cream', '4 pounds potatoes'],
      author: { name: 'Ana' },
    });
  });

  it('gives the name and image of a page without recipe data', () => {
    expect(
      readSentPage(hashOf({ title: 'Gratin | Example', site: 'Example', data: [] }), LINK),
    ).toEqual({ title: 'Gratin', imageUrl: null, recipe: null });
  });

  it('puts the headings of the page among the ingredients', () => {
    const lines = [
      ['Sauce', 'h4'],
      ['3 cups cream', 'li'],
      ['Layers', 'h4'],
      ['4 pounds potatoes', 'li'],
    ];
    expect(readSentPage(hashOf({ data: [recipe], lines }), LINK)?.recipe?.recipeIngredient).toEqual(
      ['Sauce:', '3 cups cream', 'Layers:', '4 pounds potatoes'],
    );
  });

  it('refuses anything not in its shape', () => {
    for (const hash of [
      '',
      '#page=',
      '#other',
      '#page=%E0%A4%A',
      '#page=nonsense',
      hashOf(null),
      hashOf({ title: 'No data' }),
      hashOf({ title: 7, data: [] }),
    ]) {
      expect(readSentPage(hash, LINK), hash).toBeNull();
    }
    expect(readSentPage(hashOf({ data: [] }), '')).toBeNull();
  });

  it('never gives an image that is not a web address', () => {
    const read = readSentPage(hashOf({ image: 'javascript:alert(1)', data: [recipe] }), LINK);
    expect(read?.imageUrl).toBeNull();
  });
});

describe('bookmarkAddress', () => {
  it('is one javascript: address, a program that parses, opening the app it came from', () => {
    const address = bookmarkAddress('https://meals.example.com');
    expect(address).toMatch(/^javascript:\S+$/);
    const program = decodeURIComponent(address.slice('javascript:'.length));
    expect(program).toContain('"https://meals.example.com"');
    expect(() => new Function(program)).not.toThrow();
  });
});
