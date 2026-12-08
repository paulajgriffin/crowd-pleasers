/**
 * Dish details (design section 5, Dish details): reading what a recipe
 * stores, working out a course, cuisine and method, and writing the dish
 * form's changes back.
 */
import { describe, expect, it } from 'vitest';
import {
  detailProperties,
  dishDetails,
  formatMinutes,
  isoDuration,
  parseMinutes,
  storedDetails,
  withDetailChanges,
  withDetails,
  workedOutDetails,
} from '../../src/shared/details';
import { hasRecipeText } from '../../src/shared/recipe';
import { hasRecipeSource } from '../../src/shared/rules';
import { Recipe } from '../../src/shared/types';

const base = { '@context': 'https://schema.org', '@type': 'Recipe' } as const;
const stored = (fields: Record<string, unknown>) => storedDetails({ ...base, ...fields });

describe('reading what a page gave', () => {
  it('takes the first course a category names', () => {
    expect(stored({ recipeCategory: 'Cake, Dessert' }).course).toBe('Dessert');
    expect(stored({ recipeCategory: ['Weeknight', 'Main Course'] }).course).toBe('Main');
    expect(stored({ recipeCategory: 'Dinner' }).course).toBe('Main');
    expect(stored({ recipeCategory: 'Entree' }).course).toBe('Main');
    expect(stored({ recipeCategory: 'side dish' }).course).toBe('Side');
    expect(stored({ recipeCategory: 'Appetizers' }).course).toBe('Snack or starter');
    expect(stored({ recipeCategory: 'Snack or starter' }).course).toBe('Snack or starter');
  });

  it('treats a category that names no course as none given', () => {
    expect(stored({ recipeCategory: 'Weeknight' })).toEqual({});
    expect(stored({ recipeCategory: 42 })).toEqual({});
  });

  it('reads an empty list as "none"', () => {
    expect(stored({ recipeCategory: [] }).course).toBeNull();
    expect(stored({ recipeCuisine: [] }).cuisine).toEqual([]);
    expect(stored({ cookingMethod: [] }).method).toEqual([]);
  });

  it("keeps a page's own cuisines and methods, in the app's spelling where it knows them", () => {
    expect(stored({ recipeCuisine: 'italian, Turkish' }).cuisine).toEqual(['Italian', 'Turkish']);
    expect(stored({ recipeCuisine: ['French', 'french'] }).cuisine).toEqual(['French']);
    expect(stored({ cookingMethod: 'slow cooker' }).method).toEqual(['Slow cooker']);
    expect(stored({ cookingMethod: 'Baking' }).method).toEqual(['Baking']);
  });

  it('shows the three diets and no others', () => {
    expect(
      stored({
        suitableForDiet: ['https://schema.org/VeganDiet', 'http://schema.org/LowFatDiet'],
      }).diets,
    ).toEqual(['Vegan']);
    expect(stored({ suitableForDiet: 'VegetarianDiet, GlutenFreeDiet' }).diets).toEqual([
      'Vegetarian',
      'Gluten-free',
    ]);
    expect(stored({ suitableForDiet: 'https://schema.org/KosherDiet' }).diets).toBeUndefined();
  });

  it('reads times, adding preparation and cooking up when there is no total', () => {
    expect(stored({ totalTime: 'PT1H30M', prepTime: 'PT0H10M' })).toEqual({
      totalMinutes: 90,
      handsOnMinutes: 10,
    });
    expect(stored({ prepTime: 'PT15M', cookTime: 'PT1H' })).toEqual({
      totalMinutes: 75,
      handsOnMinutes: 15,
    });
    expect(stored({ totalTime: 'P1DT2H' }).totalMinutes).toBe(1560);
    expect(stored({ totalTime: 'about an hour' })).toEqual({});
    expect(stored({ totalTime: 'PT0M' })).toEqual({});
  });

  it('reads the first author and a plain description', () => {
    expect(stored({ author: { '@type': 'Person', name: ' A. Cook ' } }).author).toBe('A. Cook');
    expect(stored({ author: [{ url: '#x' }, 'B. Baker'] }).author).toBe('B. Baker');
    expect(stored({ author: { url: '#about' } }).author).toBeUndefined();
    expect(stored({ description: '<p>Rich &amp; quick.</p>\n' }).description).toBe('Rich & quick.');
  });

  it('has nothing for a dish without a recipe', () => {
    expect(storedDetails(null)).toEqual({});
  });
});

describe('working out a course', () => {
  const course = (name: string, ingredients: string[] = []) =>
    workedOutDetails(name, ingredients).course;

  it.each([
    ['Mashed potatoes', 'Side'],
    ['Corn on the cob', 'Side'],
    ['Sesame cucumber salad', 'Side'],
    ['Roasted mushrooms', 'Side'],
    ['Baked beans (from a can)', 'Side'],
    ['Green beans with almonds', 'Side'],
    ['Cranberry sauce', 'Sauce or condiment'],
    ['Maple Pumpkin Overnight Oats', 'Breakfast'],
    ['New York cheesecake', 'Dessert'],
    ['Salted peanut butter cookies', 'Dessert'],
    ['Pumpkin Bread', 'Bread'],
    ['Cheese Platter', 'Snack or starter'],
    ['Grilled chicken thighs', 'Main'],
    ['Shrimp tacos', 'Main'],
    ['Black bean soup with toasted cumin seed crema', 'Main'],
    ['Simple Lasagna with Hearty Tomato-Meat Sauce', 'Main'],
    ['Roasted vegetable lasagna', 'Main'],
    ['Chicken pot pie', 'Main'],
    ['Chicken salad', 'Main'],
    ['Pot roast', 'Main'],
    ['Shakshuka', 'Main'],
  ])('%s is %s', (name, expected) => {
    expect(course(name)).toBe(expected);
  });

  it('falls back on the ingredient list', () => {
    expect(course('Sunday special', ['2 pounds pork shoulder', '1 onion'])).toBe('Main');
    expect(course('Lemon squares', ['1 cup flour', '1/2 cup sugar', '1 stick butter'])).toBe(
      'Dessert',
    );
  });

  it('has none for a name it cannot place', () => {
    expect(course('Tuesday special')).toBeNull();
  });
});

describe('working out a cuisine and a method', () => {
  it('reads them from the name only', () => {
    expect(workedOutDetails('Sheet-pan gnocchi with sausage')).toMatchObject({
      cuisine: ['Italian'],
      method: ['Sheet pan'],
    });
    expect(workedOutDetails('Slow-Cooker Chicken Ramen').method).toEqual(['Slow cooker']);
    expect(workedOutDetails('Chicken tikka masala').cuisine).toEqual(['Indian']);
    expect(workedOutDetails('Mashed potatoes')).toMatchObject({ cuisine: [], method: [] });
  });

  it('does not take a cuisine from an ingredient in the name', () => {
    expect(workedOutDetails('Tahini and Chocolate Chunk Cake').cuisine).toEqual([]);
  });
});

describe('the details shown', () => {
  it('works out what is not stored, and says which', () => {
    expect(dishDetails({ name: 'Sheet-pan gnocchi with sausage', recipe: null })).toEqual({
      course: 'Main',
      cuisine: ['Italian'],
      method: ['Sheet pan'],
      diets: [],
      totalMinutes: null,
      handsOnMinutes: null,
      author: null,
      description: null,
      workedOut: ['course', 'cuisine', 'method'],
    });
  });

  it('shows what is stored as it is, "none" included', () => {
    const recipe = Recipe.parse({
      ...base,
      recipeCategory: 'Side',
      recipeCuisine: [],
      totalTime: 'PT45M',
      author: 'A. Cook',
    });
    expect(dishDetails({ name: 'Sheet-pan gnocchi with sausage', recipe })).toMatchObject({
      course: 'Side',
      cuisine: [],
      method: ['Sheet pan'],
      totalMinutes: 45,
      author: 'A. Cook',
      workedOut: ['method'],
    });
  });

  it('never works out a diet', () => {
    const recipe = Recipe.parse({ ...base, recipeIngredient: ['1 carrot', '1 onion'] });
    expect(dishDetails({ name: 'Carrot soup', recipe }).diets).toEqual([]);
  });
});

describe('times as text', () => {
  it('shows minutes as hours and minutes', () => {
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(60)).toBe('1 hr');
    expect(formatMinutes(200)).toBe('3 hr 20 min');
  });

  it.each([
    ['45', 45],
    ['45 min', 45],
    ['1 hr 30 min', 90],
    ['1h30', 90],
    ['1.5 hours', 90],
    ['1:30', 90],
    ['2 hours', 120],
    ['1 hour and 5 minutes', 65],
  ])('reads "%s"', (text, minutes) => {
    expect(parseMinutes(text)).toBe(minutes);
  });

  it('reads nothing from what is not a time', () => {
    expect(parseMinutes('')).toBeNull();
    expect(parseMinutes('a while')).toBeNull();
    expect(parseMinutes('0')).toBeNull();
  });

  it('stores a duration', () => {
    expect(isoDuration(90)).toBe('PT1H30M');
    expect(isoDuration(120)).toBe('PT2H');
    expect(isoDuration(45)).toBe('PT45M');
  });
});

describe('writing the form’s changes', () => {
  const page = detailProperties({ ...base, recipeCategory: 'Cake, Dessert', totalTime: 'PT1H' });

  it("leaves what was not changed in the page's own words", () => {
    expect(withDetailChanges(page, { author: 'A. Cook' })).toEqual({
      recipeCategory: 'Cake, Dessert',
      totalTime: 'PT1H',
      author: 'A. Cook',
    });
  });

  it('stores a choice, "none" as an empty list, and clears what is emptied', () => {
    const out = withDetailChanges(page, {
      course: null,
      cuisine: ['italian', 'Turkish'],
      method: [],
      diets: ['Vegan'],
      totalMinutes: null,
      handsOnMinutes: 20,
      description: '  ',
    });
    expect(out).toEqual({
      recipeCategory: [],
      recipeCuisine: ['Italian', 'Turkish'],
      cookingMethod: [],
      suitableForDiet: ['https://schema.org/VeganDiet'],
      prepTime: 'PT20M',
    });
    expect(storedDetails(out)).toEqual({
      course: null,
      cuisine: ['Italian', 'Turkish'],
      method: [],
      diets: ['Vegan'],
      handsOnMinutes: 20,
    });
  });

  it("clears a total that was added up from a page's times", () => {
    const times = { prepTime: 'PT10M', cookTime: 'PT30M' };
    expect(storedDetails(times).totalMinutes).toBe(40);
    const cleared = withDetailChanges(times, { totalMinutes: null });
    expect(cleared).toEqual({ prepTime: 'PT10M' });
    expect(storedDetails(cleared).totalMinutes).toBeUndefined();
    expect(storedDetails(withDetailChanges(times, { totalMinutes: 60 })).totalMinutes).toBe(60);
  });

  it('removes diets when none is left', () => {
    expect(
      withDetailChanges({ suitableForDiet: ['https://schema.org/VeganDiet'] }, { diets: [] }),
    ).toEqual({});
  });
});

describe('a dish without recipe text', () => {
  it('can hold details alone, which is not a recipe to cook from', () => {
    const recipe = withDetails(null, { recipeCategory: 'Side' });
    expect(recipe).toEqual({ ...base, recipeCategory: 'Side' });
    expect(Recipe.safeParse(recipe).success).toBe(true);
    expect(hasRecipeText(recipe)).toBe(false);
    expect(hasRecipeSource({ recipe, linkUrl: null, cookbookTitle: null })).toBe(false);
  });

  it('has no recipe at all without details', () => {
    expect(withDetails(null, {})).toBeNull();
    expect(Recipe.safeParse(base).success).toBe(false);
  });

  it("replaces a recipe's details and keeps the rest", () => {
    const recipe = Recipe.parse({
      ...base,
      recipeIngredient: ['1 egg'],
      recipeCategory: 'Breakfast',
      author: 'A. Cook',
      nutrition: { calories: '90 kcal' },
    });
    const out = withDetails(recipe, { recipeCategory: 'Main' });
    expect(out).toEqual({
      ...base,
      recipeIngredient: ['1 egg'],
      nutrition: { calories: '90 kcal' },
      recipeCategory: 'Main',
    });
    expect(hasRecipeText(out)).toBe(true);
  });
});
