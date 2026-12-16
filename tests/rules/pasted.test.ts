/**
 * Pasted recipe text (design section 5, Pasted recipe text): text from anywhere
 * read into the recipe layout by fixed rules, or left alone.
 */
import { describe, expect, it } from 'vitest';
import { readPastedRecipe } from '../../src/shared/pasted';
import { recipeFromText } from '../../src/shared/recipe';

const read = (lines: string[]) => readPastedRecipe(lines.join('\n'));

/** Smitten Kitchen's three-bean chili of 2014, as copied from its page (shortened). */
const CHILI = [
  'Three-Bean Chili',
  '',
  'Yield: About 9 cups chili; 8 smaller servings or 4 to 6 large ones',
  '',
  '1 tablespoon olive oil',
  '1 medium onion, chopped small',
  '1 to 2 peppers of your choice (see Notes, below), finely chopped',
  '3 cloves garlic, minced',
  '1 1/2 teaspoons table salt or 2 1/2 teaspoons kosher or coarse salt',
  '1 12-ounce bottle beer',
  '3 1/2 to 4 cups water',
  '',
  'To serve: Lime wedges, sour cream, diced white onion, cilantro, corn or flour tortillas or tortilla chips or rice',
  '',
  'Heat oil in the bottom of a medium-sized heavy pot. Once warm, add onion and cook for 5 minutes, until translucent.',
  '',
  'If finishing on the stove: Add tomatoes, dried beans and the smaller amount of water. Simmer for 2 1/2 to 3 hours.',
  '',
  'Serve as-is or with fixings of your choice.',
  '',
  'Notes:',
  '',
  'Peppers: The most important decision you make about your chili is in the chiles themselves.',
  'Beer: Use whatever type you’d like here. I used Dos Equis.',
];

describe('reading pasted recipe text', () => {
  it('reads a page’s recipe copied as text: title, yield, ingredients, steps, and leaves out the notes', () => {
    const r = read(CHILI)!;
    expect(r.title).toBe('Three-Bean Chili');
    expect(r.ingredients).toBe(8);
    expect(r.steps).toBe(3);
    expect(r.text).toBe(
      [
        'Makes About 9 cups chili; 8 smaller servings or 4 to 6 large ones',
        '',
        'Ingredients',
        '- 1 tablespoon olive oil',
        '- 1 medium onion, chopped small',
        '- 1 to 2 peppers of your choice (see Notes, below), finely chopped',
        '- 3 cloves garlic, minced',
        '- 1 1/2 teaspoons table salt or 2 1/2 teaspoons kosher or coarse salt',
        '- 1 12-ounce bottle beer',
        '- 3 1/2 to 4 cups water',
        '- To serve: Lime wedges, sour cream, diced white onion, cilantro, corn or flour tortillas or tortilla chips or rice',
        '',
        'Steps',
        '1. Heat oil in the bottom of a medium-sized heavy pot. Once warm, add onion and cook for 5 minutes, until translucent.',
        '2. If finishing on the stove: Add tomatoes, dried beans and the smaller amount of water. Simmer for 2 1/2 to 3 hours.',
        '3. Serve as-is or with fixings of your choice.',
      ].join('\n'),
    );
    expect(r.leftOut).toEqual([
      'Three-Bean Chili',
      'Notes:',
      'Peppers: The most important decision you make about your chili is in the chiles themselves.',
      'Beer: Use whatever type you’d like here. I used Dos Equis.',
    ]);
  });

  it('gives text the recipe layout stores with its parts', () => {
    const stored = recipeFromText(read(CHILI)!.text)!;
    expect(stored.recipeIngredient).toHaveLength(8);
    expect(Array.isArray(stored.recipeInstructions)).toBe(true);
  });

  it('reads several label lines on one line, and leaves a source out rather than taking it for the author', () => {
    const r = read([
      'Servings: 4 large or 6 smaller patties Time: 40 minutes Source: Smitten Kitchen',
      '1 pound russet potatoes, peeled',
      'Salt',
      '1 tablespoon potato starch',
      'Neutral, high-heat oil for frying',
      '',
      'Cook your potatoes: Place potato chunks in a pot of cold, salted water and turn the heat to high.',
    ])!;
    expect(r.text.split('\n')[0]).toBe('Makes 4 large or 6 smaller patties');
    expect(r.totalMinutes).toBe(40);
    expect(r.author).toBeNull();
    expect(r.leftOut).toEqual(['Source: Smitten Kitchen']);
    expect(r.ingredients).toBe(4);
  });

  it('adds a preparation and a cooking time up to the total, and reads the author', () => {
    const r = read([
      'Prep time: 15 minutes',
      'Cook time: 1 hour',
      'By: A. Cook',
      '2 cups flour',
      '1 cup milk',
      '',
      'Whisk the flour and milk together until smooth, then rest for an hour.',
    ])!;
    expect(r.handsOnMinutes).toBe(15);
    expect(r.totalMinutes).toBe(75);
    expect(r.author).toBe('A. Cook');
  });

  it('follows headings when the text has them, with a step that is one short line', () => {
    const r = read([
      'Ingredients',
      '- 1 lb cranberries',
      '- 1 orange zested',
      '- stick cinnamon',
      '',
      'Directions:',
      'Stick it all in a pot',
    ])!;
    expect(r.text).toBe(
      [
        'Ingredients',
        '- 1 lb cranberries',
        '- 1 orange zested',
        '- stick cinnamon',
        '',
        'Steps',
        '1. Stick it all in a pot',
      ].join('\n'),
    );
  });

  it('keeps lines with no amount in the ingredients, and reads an abbreviation’s full stop as no sentence', () => {
    const r = read([
      'Olive oil, as needed',
      '1 15-oz. can pure pumpkin purée',
      '¼ tsp. Diamond Crystal or Morton kosher salt',
      'Coarse sea salt, for sprinkling',
      '',
      'Mix everything in a bowl and leave it overnight in the fridge.',
    ])!;
    expect(r.ingredients).toBe(4);
    expect(r.steps).toBe(1);
  });

  it('takes numbers and bullets off steps, and makes short lines between them section headings', () => {
    const r = read([
      '200 g flour',
      '100 g butter',
      '',
      'Crust',
      '1. Rub the butter into the flour until it looks like breadcrumbs.',
      'Filling:',
      '2. Whisk the eggs and cream together and pour them into the crust.',
    ])!;
    expect(r.text.split('\n').slice(-5)).toEqual([
      'Steps',
      'Crust',
      '1. Rub the butter into the flour until it looks like breadcrumbs.',
      'Filling',
      '2. Whisk the eggs and cream together and pour them into the crust.',
    ]);
  });

  it('trims a title as a page’s is', () => {
    expect(read(['Black Bean Soup Recipe | Some Site', '1 can beans', '2 cups stock'])!.title).toBe(
      'Black Bean Soup',
    );
    expect(
      read(['1 can beans', '2 cups stock', '', 'Simmer the beans in the stock.'])!.title,
    ).toBeNull();
  });

  it('leaves alone text with no ingredient list: a few lines of method read better as written', () => {
    expect(
      read([
        'Marinate 2 lb boneless thighs in olive oil, lemon, garlic, oregano, salt.',
        'At least 1 hour, up to overnight.',
        '',
        'Grill over medium-high, 5–6 minutes a side.',
      ]),
    ).toBeNull();
    expect(readPastedRecipe('')).toBeNull();
    expect(readPastedRecipe('Just a note to self about dinner.')).toBeNull();
  });
});

describe('what counts as an amount', () => {
  it('reads a step that starts with a measure word as a step', () => {
    const r = readPastedRecipe(
      '1 lb cranberries\n1 orange, zested\n1 cinnamon stick\n\nStick it all in a pot and simmer until it pops.',
    )!;
    expect(r.ingredients).toBe(3);
    expect(r.steps).toBe(1);
  });

  it('counts a number in words before a food, but not in a title', () => {
    const r = readPastedRecipe(
      'Two Bean Salad\n\ntwo eggs\na pinch of salt\n\nBeat the eggs with the salt.',
    )!;
    expect(r.title).toBe('Two Bean Salad');
    expect(r.ingredients).toBe(2);
  });
});
