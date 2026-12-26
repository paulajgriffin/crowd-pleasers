/** Diets (design section 5, Tags, Diet): what the app gives from a page and an ingredient list. */
import { describe, expect, it } from 'vitest';
import {
  answersFor,
  dietKeys,
  dietKeysFromIngredients,
  statedDietKeys,
} from '../../src/shared/diets';
import { Recipe } from '../../src/shared/types';

/** What a list fits of Vegan, Vegetarian, Pescatarian and Dairy-free. Gluten-free has tests of its own. */
const from = (...lines: string[]) =>
  dietKeysFromIngredients(lines).filter((key) => key !== 'gluten-free');
const glutenFree = (...lines: string[]) => dietKeysFromIngredients(lines).includes('gluten-free');
const recipe = (more: Record<string, unknown>) =>
  Recipe.parse({ '@context': 'https://schema.org', '@type': 'Recipe', ...more });

describe('from an ingredient list', () => {
  it('gives the strictest of Vegan, Vegetarian and Pescatarian that fits', () => {
    expect(from('1 pound cranberries', '2 cups sugar', '1 orange')).toEqual(['vegan']);
    expect(from('2 cups flour', '1 cup olive oil', '2 large eggs')).toEqual([
      'vegetarian',
      'dairy-free',
    ]);
    expect(from('1 pound potatoes', '2 cups heavy cream', '2 ounces Parmesan')).toEqual([
      'vegetarian',
    ]);
    expect(from('2 salmon fillets', '1 lemon', '1 tablespoon olive oil')).toEqual([
      'pescatarian',
      'dairy-free',
    ]);
    expect(from('2 salmon fillets', '1 lemon', '2 tablespoons butter')).toEqual(['pescatarian']);
  });

  it('gives Dairy-free to a dish with meat and no dairy, and nothing to one with both', () => {
    expect(from('2 pounds beef chuck', '1 quart chicken stock', '1 onion')).toEqual(['dairy-free']);
    expect(from('8 chicken thighs', '4 tablespoons butter', '1/2 cup miso')).toEqual([]);
  });

  it('gives Gluten-free beside the others, to a list that names no gluten', () => {
    expect(dietKeysFromIngredients(['1 pound potatoes', '1 tablespoon olive oil', 'Salt'])).toEqual(
      ['vegan', 'gluten-free'],
    );
    expect(
      dietKeysFromIngredients(['2 pounds chicken thighs', '1 cup heavy cream', '1 onion']),
    ).toEqual(['gluten-free']);
    expect(dietKeysFromIngredients(['2 cups flour', '1 cup olive oil', '2 large eggs'])).toEqual([
      'vegetarian',
      'dairy-free',
    ]);
    // Too short to judge by, as for the others.
    expect(glutenFree('1 potato', 'Salt')).toBe(false);
  });

  it('rules Gluten-free out for wheat, barley and rye and what is made of them', () => {
    const rest = ['1 onion', '2 carrots'];
    for (const line of [
      '1 1/4 cups (160 grams) all-purpose flour',
      'Crusty bread (optional), for serving',
      '12 no-boil lasagna noodles',
      '2 packages potato gnocchi',
      '½ cup pearl barley',
      '1 cup couscous',
      '1/2 cup panko',
      '1 sheet puff pastry',
      '4 flour tortillas',
      '1 bottle beer',
      '2 tablespoons malt vinegar',
      '1 cup rye berries',
      '8 ounces soba',
      '1 tablespoon vital wheat gluten',
    ]) {
      expect([line, glutenFree(line, ...rest)]).toEqual([line, false]);
    }
  });

  it('rules Gluten-free out for a food that has gluten in some brands only', () => {
    const rest = ['1 onion', '2 carrots'];
    for (const line of [
      '3 tablespoons soy sauce, tamari, or coconut aminos',
      '2 tablespoons tamari',
      '½ cup white miso',
      '1 quart chicken stock',
      '3 cups vegetable broth',
      '1¼ cups old-fashioned oats',
      '3/4 pound sweet Italian sausage',
      '1 tablespoon Worcestershire sauce',
      '2 tablespoons hoisin sauce',
      '1 packet taco seasoning',
      '1 can cream of mushroom soup',
      '2 veggie burgers',
    ]) {
      expect([line, glutenFree(line, ...rest)]).toEqual([line, false]);
    }
  });

  it('is not fooled by what says it is gluten-free or is made of something else', () => {
    expect(
      glutenFree(
        '2 tablespoons gluten-free tamari',
        '8 ounces rice noodles',
        '6 corn tortillas',
        '1 cup almond flour',
        '1 cup certified gluten-free rolled oats',
        '1/2 cup buckwheat flour',
        '2 tablespoons cornstarch',
        '1 can ginger ale',
        '1 3/4 cups smooth peanut butter',
        '1 cup rice',
      ),
    ).toBe(true);
    // The words say it of one food, not of the one after "or".
    expect(glutenFree('gluten-free pasta or spaghetti', '1 onion', '2 carrots')).toBe(false);
    expect(glutenFree('soy sauce (gluten-free if needed)', '1 onion', '2 carrots')).toBe(false);
  });

  it('gives nothing for a list too short to judge by, headings not counted', () => {
    expect(from()).toEqual([]);
    expect(from('1 carrot', '1 onion')).toEqual([]);
    expect(from('For the salad:', '1 carrot', '1 onion')).toEqual([]);
    expect(from('For the salad:', '1 carrot', '1 onion', '1 lemon')).toEqual(['vegan']);
  });

  it('is ruled out by anything a line could be', () => {
    // An alternative is enough.
    expect(from('3 cups chicken or vegetable broth', '1 cup rice', '1 onion')).toEqual([
      'dairy-free',
    ]);
    expect(from('2/3 cup neutral oil or melted butter', '2 cups flour', '1 cup sugar')).toEqual([
      'vegetarian',
    ]);
    // A stock that does not say what it is made of is taken for meat.
    expect(from('1 quart stock', '1 cup lentils', '1 onion')).toEqual(['dairy-free']);
    expect(from('1 quart vegetable stock', '1 cup lentils', '1 onion')).toEqual(['vegan']);
    // What hides an animal product.
    expect(from('1 tablespoon Worcestershire sauce', '1 cup lentils', '1 onion')).toEqual([
      'pescatarian',
      'dairy-free',
    ]);
    expect(from('1 cup kimchi', '2 cups rice', '1 scallion')).toEqual(['dairy-free']);
    expect(from('1 tablespoon honey', '2 cups oats', '1 cup almonds')).toEqual([
      'vegetarian',
      'dairy-free',
    ]);
    expect(from('1 package egg noodles', '1 carrot', '1 tablespoon sesame oil')).toEqual([
      'vegetarian',
      'dairy-free',
    ]);
  });

  it('calls a dish Pescatarian only when a line is fish for certain', () => {
    expect(
      from(
        '1 tablespoon vegetarian stir-fry sauce or oyster sauce',
        '1 head broccoli',
        '1 tablespoon sesame oil',
      ),
    ).toEqual(['dairy-free']);
    expect(from('1 pound shrimp, peeled or unpeeled', '1 lemon', '2 cloves garlic')).toEqual([
      'pescatarian',
      'dairy-free',
    ]);
    expect(from('1 pound salmon or trout fillets', '1 lemon', '2 cloves garlic')).toEqual([
      'pescatarian',
      'dairy-free',
    ]);
    // Fish beside meat is neither.
    expect(from('1 pound shrimp', '8 ounces chorizo', '2 cups rice')).toEqual(['dairy-free']);
  });

  it('is not fooled by what only sounds like meat, fish, dairy or egg', () => {
    expect(
      from(
        '2 ribs celery',
        '1 can coconut milk',
        '2 tablespoons peanut butter',
        '1 butternut squash',
        '8 ounces oyster mushrooms',
        '1 eggplant',
        '1 teaspoon cream of tartar',
        '1 tablespoon vegan butter',
        '1 cup vegetable broth',
      ),
    ).toEqual(['vegan']);
    // A meat substitute that says vegetarian may hold egg or dairy.
    expect(from('4 vegetarian sausages', '1 onion', '1 can white beans')).toEqual([
      'vegetarian',
      'dairy-free',
    ]);
    expect(from('1 cup milk of choice', '1 cup oats', '1 banana')).toEqual(['vegetarian']);
  });
});

describe('what the page says', () => {
  it('reads vegan, vegetarian and gluten-free, as schema.org writes them or as words', () => {
    expect(statedDietKeys(recipe({ suitableForDiet: 'https://schema.org/VeganDiet' }))).toEqual([
      'vegan',
    ]);
    expect(
      statedDietKeys(
        recipe({ suitableForDiet: ['http://schema.org/GlutenFreeDiet', 'VegetarianDiet'] }),
      ),
    ).toEqual(['vegetarian', 'gluten-free']);
    expect(statedDietKeys(recipe({ suitableForDiet: 'https://schema.org/LowFatDiet' }))).toEqual(
      [],
    );
    expect(statedDietKeys(null)).toEqual([]);
  });
});

describe('the diets a dish is given', () => {
  it('are what the page says with no ingredient list', () => {
    expect(dietKeys(recipe({ suitableForDiet: 'https://schema.org/GlutenFreeDiet' }))).toEqual([
      'gluten-free',
    ]);
    expect(dietKeys(null)).toEqual([]);
  });

  it('are the strictest of the page and the list, in the order they are shown', () => {
    // The page says vegetarian and gluten-free; the list fits vegan.
    expect(
      dietKeys(
        recipe({
          suitableForDiet: [
            'https://schema.org/VegetarianDiet',
            'https://schema.org/GlutenFreeDiet',
          ],
          recipeIngredient: ['1 cup rice', '1 can coconut milk', '1 mango'],
        }),
      ),
    ).toEqual(['vegan', 'gluten-free']);
    // The page says vegan: Dairy-free is not said twice.
    expect(
      dietKeys(
        recipe({
          suitableForDiet: 'https://schema.org/VeganDiet',
          recipeIngredient: ['1 cup rice', '1 onion', '1 cup vegetable stock'],
        }),
      ),
    ).toEqual(['vegan']);
  });
});

describe('a stricter diet answering for a looser one', () => {
  it('goes one way', () => {
    expect(answersFor('vegan', 'vegetarian')).toBe(true);
    expect(answersFor('vegan', 'pescatarian')).toBe(true);
    expect(answersFor('vegan', 'dairy-free')).toBe(true);
    expect(answersFor('vegetarian', 'pescatarian')).toBe(true);
    expect(answersFor('vegan', 'vegan')).toBe(true);
    expect(answersFor('vegetarian', 'vegan')).toBe(false);
    expect(answersFor('vegetarian', 'dairy-free')).toBe(false);
    expect(answersFor('vegan', 'gluten-free')).toBe(false);
    expect(answersFor('pescatarian', 'vegetarian')).toBe(false);
    expect(answersFor(null, 'vegan')).toBe(false);
    expect(answersFor('vegan', null)).toBe(false);
  });
});
