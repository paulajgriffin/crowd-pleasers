/**
 * Recipes (design section 5, Recipes, and 6.6): a page's Recipe data put in
 * the stored JSON-LD shape, and stored recipes as text and back.
 */
import { describe, expect, it } from 'vitest';
import { fixtureLinkPreviews } from '../../src/shared/fixtures';
import {
  recipeExtras,
  recipeFromJsonLd,
  recipeFromText,
  recipeToText,
  withExtras,
} from '../../src/shared/recipe';
import { RECIPE_EXTRAS_MAX, Recipe } from '../../src/shared/types';

const recipe = (fields: Record<string, unknown>) => ({ '@type': 'Recipe', ...fields });

/** What an import shows in the form: the page's data, stored shape, as text. */
const importedText = (data: unknown) => {
  const r = recipeFromJsonLd(data);
  return r && recipeToText(r);
};

describe('finding the recipe', () => {
  const r = recipe({ recipeIngredient: ['1 egg'] });

  it.each([
    ['at the top', r],
    ['in a list of blocks', [{ '@type': 'WebSite' }, r]],
    ['in @graph', { '@context': 'https://schema.org', '@graph': [{ '@type': 'Person' }, r] }],
    ['as a page’s mainEntity', { '@type': 'WebPage', mainEntity: r }],
    ['with several types', { ...r, '@type': ['NewsArticle', 'Recipe'] }],
    ['with a prefixed type', { ...r, '@type': 'schema:Recipe' }],
    ['with a full type URL', { ...r, '@type': 'https://schema.org/Recipe' }],
  ])('finds it %s', (_, data) => {
    expect(importedText(data)).toBe('Ingredients\n- 1 egg');
  });

  it('gives null with no recipe, or a recipe with neither ingredients nor steps', () => {
    expect(importedText([])).toBeNull();
    expect(importedText({ '@type': 'Article', name: 'Soup' })).toBeNull();
    expect(importedText('Recipe')).toBeNull();
    expect(importedText(recipe({ name: 'Soup', recipeYield: '4' }))).toBeNull();
    expect(
      importedText(recipe({ recipeIngredient: [' ', ''], recipeInstructions: [] })),
    ).toBeNull();
  });

  it('stops on absurdly deep data', () => {
    let deep: unknown = recipe({ recipeIngredient: ['1 egg'] });
    for (let i = 0; i < 50; i++) deep = { child: deep };
    expect(importedText(deep)).toBeNull();
  });
});

describe('formatting', () => {
  it('lays out yield, ingredients and numbered steps', () => {
    expect(
      importedText(
        recipe({
          recipeYield: '4 servings',
          recipeIngredient: ['1 cup rice', '2 cups stock'],
          recipeInstructions: [
            { '@type': 'HowToStep', text: 'Toast the rice.' },
            { '@type': 'HowToStep', text: 'Add the stock.' },
          ],
        }),
      ),
    ).toBe(
      'Serves 4\n\nIngredients\n- 1 cup rice\n- 2 cups stock\n\nSteps\n1. Toast the rice.\n2. Add the stock.',
    );
  });

  it.each([
    [4, 'Serves 4'],
    ['6', 'Serves 6'],
    ['4-6', 'Serves 4-6'],
    ['4 to 6 people', 'Serves 4 to 6'],
    ['6 as a main', 'Serves 6 as a main'],
    ['4 servings as a side', 'Serves 4 as a side'],
    [['8', '8 servings'], 'Serves 8'],
    ['Serves 4', 'Serves 4'],
    ['makes 24 cookies', 'Makes 24 cookies'],
    ['Yield: 2 loaves', 'Makes 2 loaves'],
    ['Servings: 4', 'Serves 4'],
    ['Servings: Serves 4 to 6 as a main', 'Serves 4 to 6 as a main'],
    ['1 9-inch pie', 'Makes 1 9-inch pie'],
    ['24 cookies', 'Makes 24 cookies'],
  ])('reads the yield %j as “%s”', (recipeYield, line) => {
    const text = importedText(recipe({ recipeYield, recipeIngredient: ['1 egg'] }));
    expect(text!.split('\n')[0]).toBe(line);
  });

  it('leaves out the yield line when there is none', () => {
    expect(importedText(recipe({ recipeYield: ' ', recipeIngredient: ['1 egg'] }))).toBe(
      'Ingredients\n- 1 egg',
    );
  });

  it('cleans text: entities, tags, spaces and bullets', () => {
    expect(
      importedText(
        recipe({
          recipeIngredient: [
            '1 &frac12; cups <b>flour</b>',
            '  2   eggs ',
            '- 1 tsp salt',
            'Salt &amp; pepper',
          ],
        }),
      ),
    ).toBe('Ingredients\n- 1 ½ cups flour\n- 2 eggs\n- 1 tsp salt\n- Salt & pepper');
  });

  it('accepts the older `ingredients` property', () => {
    expect(importedText(recipe({ ingredients: ['1 egg'] }))).toBe('Ingredients\n- 1 egg');
  });
});

describe('instructions in every shape', () => {
  const steps = (recipeInstructions: unknown) =>
    importedText(recipe({ recipeInstructions }))?.replace(/^Steps\n/, '');

  it('one block of text, split into lines, with its own numbers removed', () => {
    expect(steps('1. Soak the beans.\n2) Drain.\r\n\nStep 3: Simmer.\n350°F oven, 2 hours')).toBe(
      '1. Soak the beans.\n2. Drain.\n3. Simmer.\n4. 350°F oven, 2 hours',
    );
  });

  it('HTML text, split at paragraphs, line breaks and list items', () => {
    expect(steps('<p>Soak.</p><p>Drain.<br>Rinse.</p><ol><li>Simmer.</li></ol>')).toBe(
      '1. Soak.\n2. Drain.\n3. Rinse.\n4. Simmer.',
    );
  });

  it('a list of strings', () => {
    expect(steps(['Soak.', 'Drain.'])).toBe('1. Soak.\n2. Drain.');
  });

  it('HowToSteps, preferring text over name, and keeping a step that has only a name', () => {
    expect(
      steps([
        { '@type': 'HowToStep', name: 'Soak', text: 'Soak the beans overnight.' },
        { '@type': 'HowToStep', name: 'Drain the beans.' },
        { '@type': 'HowToStep', text: '<p>Simmer &amp; stir.</p>' },
      ]),
    ).toBe('1. Soak the beans overnight.\n2. Drain the beans.\n3. Simmer & stir.');
  });

  it('HowToSections become headings, numbered straight through', () => {
    expect(
      steps([
        {
          '@type': 'HowToSection',
          name: 'For the crust',
          itemListElement: [{ '@type': 'HowToStep', text: 'Mix.' }],
        },
        { '@type': 'HowToSection', name: 'Empty section', itemListElement: [] },
        {
          '@type': 'HowToSection',
          name: 'For the filling',
          itemListElement: [
            { '@type': 'HowToStep', text: 'Beat.' },
            { '@type': 'HowToStep', text: 'Bake.' },
          ],
        },
      ]),
    ).toBe('For the crust\n1. Mix.\n\nFor the filling\n2. Beat.\n3. Bake.');
  });

  it('an ItemList of ListItems, and HowToSteps holding directions', () => {
    expect(
      steps({
        '@type': 'ItemList',
        itemListElement: [
          { '@type': 'ListItem', item: { '@type': 'HowToStep', text: 'Soak.' } },
          {
            '@type': 'HowToStep',
            itemListElement: [
              { '@type': 'HowToDirection', text: 'Drain.' },
              { '@type': 'HowToTip', text: 'Keep the liquid.' },
            ],
          },
        ],
      }),
    ).toBe('1. Soak.\n2. Drain.\n3. Keep the liquid.');
  });

  it('steps without ingredients', () => {
    expect(importedText(recipe({ recipeInstructions: 'Toast.' }))).toBe('Steps\n1. Toast.');
  });
});

describe('the stored shape of an import', () => {
  it('is valid against the contract, with sections grouping their steps', () => {
    const stored = recipeFromJsonLd(
      recipe({
        recipeYield: ['8', '8 servings'],
        recipeIngredient: ['1 egg'],
        recipeInstructions: [
          'Preheat.',
          {
            '@type': 'HowToSection',
            name: 'Crust',
            itemListElement: [{ '@type': 'HowToStep', text: 'Mix.' }],
          },
          { '@type': 'HowToSection', name: 'Empty', itemListElement: [] },
        ],
        prepTime: 'PT20M',
        author: { '@type': 'Person', name: 'Someone' },
      }),
    );
    expect(stored).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      recipeYield: 'Serves 8',
      recipeIngredient: ['1 egg'],
      recipeInstructions: [
        { '@type': 'HowToStep', text: 'Preheat.' },
        {
          '@type': 'HowToSection',
          name: 'Crust',
          itemListElement: [{ '@type': 'HowToStep', text: 'Mix.' }],
        },
      ],
      prepTime: 'PT20M',
      author: { '@type': 'Person', name: 'Someone' },
    });
    expect(Recipe.parse(stored)).toEqual(stored);
  });
});

describe('other properties of an import (design section 5, Recipes)', () => {
  const steps = { recipeIngredient: ['1 egg'], recipeInstructions: 'Fry.' };

  it('keeps every other property as the page gives it, but not reviews or comments', () => {
    const stored = recipeFromJsonLd({
      '@context': 'http://schema.org/',
      ...recipe({
        ...steps,
        '@id': 'https://recipes.example/egg#recipe',
        name: 'Fried egg',
        description: 'An <em>egg</em>.',
        image: ['https://recipes.example/egg.jpg'],
        totalTime: 'PT5M',
        recipeCategory: ['Breakfast'],
        keywords: 'egg, quick',
        nutrition: { '@type': 'NutritionInformation', calories: '90 kcal' },
        aggregateRating: { '@type': 'AggregateRating', ratingValue: 4.5, ratingCount: 12 },
        commentCount: 3,
        review: [{ '@type': 'Review', reviewBody: 'Yum', author: 'A reader' }],
        reviews: [{ '@type': 'Review', reviewBody: 'Yum' }],
        comment: [{ '@type': 'Comment', text: 'Yum' }],
      }),
    })!;
    expect(recipeExtras(stored)).toEqual({
      '@id': 'https://recipes.example/egg#recipe',
      name: 'Fried egg',
      description: 'An <em>egg</em>.',
      image: ['https://recipes.example/egg.jpg'],
      totalTime: 'PT5M',
      recipeCategory: ['Breakfast'],
      keywords: 'egg, quick',
      nutrition: { '@type': 'NutritionInformation', calories: '90 kcal' },
      aggregateRating: { '@type': 'AggregateRating', ratingValue: 4.5, ratingCount: 12 },
      commentCount: 3,
    });
    // The app's own @context and @type, and the tidied shown parts.
    expect(stored['@context']).toBe('https://schema.org');
    expect(stored.recipeInstructions).toEqual([{ '@type': 'HowToStep', text: 'Fry.' }]);
    expect(Recipe.parse(stored)).toEqual(stored);
  });

  it('replaces the older names of the shown parts rather than keeping them', () => {
    const stored = recipeFromJsonLd(
      recipe({ yield: '2', ingredients: ['1 egg'], recipeInstructions: 'Fry.' }),
    )!;
    expect(stored.recipeYield).toBe('Serves 2');
    expect(recipeExtras(stored)).toEqual({});
  });

  it('resolves @id references to other nodes of the page, one level deep', () => {
    const stored = recipeFromJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'Person', '@id': '#deb', name: 'Deb', image: { '@id': '#deb-photo' } },
        { '@type': 'ImageObject', '@id': '#deb-photo', url: 'https://recipes.example/deb.jpg' },
        recipe({
          ...steps,
          author: { '@id': '#deb' },
          image: [{ '@id': '#deb-photo' }],
          isPartOf: { '@id': '#nowhere' },
        }),
      ],
    })!;
    expect(recipeExtras(stored)).toEqual({
      author: { '@type': 'Person', '@id': '#deb', name: 'Deb', image: { '@id': '#deb-photo' } },
      image: [
        { '@type': 'ImageObject', '@id': '#deb-photo', url: 'https://recipes.example/deb.jpg' },
      ],
      // A reference to nothing on the page stays as it is.
      isPartOf: { '@id': '#nowhere' },
    });
  });

  it('drops the largest until the rest fit the limit', () => {
    const big = 'x'.repeat(RECIPE_EXTRAS_MAX);
    const stored = recipeFromJsonLd(
      recipe({ ...steps, description: big, articleBody: `${big}${big}`, prepTime: 'PT5M' }),
    )!;
    expect(recipeExtras(stored)).toEqual({ prepTime: 'PT5M' });
    expect(Recipe.parse(stored)).toEqual(stored);
  });

  it('keeps nothing from a page whose recipe has neither ingredients nor steps', () => {
    expect(recipeFromJsonLd(recipe({ name: 'Soup', prepTime: 'PT5M' }))).toBeNull();
  });

  it('are none for a recipe typed by hand', () => {
    expect(recipeExtras(recipeFromText('Fry an egg.')!)).toEqual({});
  });
});

describe('other properties in the contract', () => {
  const base = { '@context': 'https://schema.org', '@type': 'Recipe', recipeInstructions: 'Fry.' };

  it('accepts and keeps any JSON', () => {
    const r = { ...base, prepTime: 'PT5M', nutrition: { calories: '90 kcal' }, video: null };
    expect(Recipe.parse(r)).toEqual(r);
  });

  it('refuses other properties over the limit, and what is not JSON', () => {
    expect(Recipe.safeParse({ ...base, a: 'x'.repeat(RECIPE_EXTRAS_MAX) }).success).toBe(false);
    expect(Recipe.safeParse({ ...base, a: () => 1 }).success).toBe(false);
    expect(Recipe.safeParse({ ...base, a: undefined }).success).toBe(false);
  });

  it('does not loosen the shown parts', () => {
    expect(Recipe.safeParse({ ...base, recipeYield: '' }).success).toBe(false);
    expect(Recipe.safeParse({ ...base, '@type': 'HowTo' }).success).toBe(false);
  });
});

describe('withExtras: other properties through an edit of the text', () => {
  const imported = recipeFromJsonLd(
    recipe({
      name: 'Egg',
      prepTime: 'PT5M',
      recipeIngredient: ['1 egg'],
      recipeInstructions: 'Fry.',
    }),
  )!;

  it("puts the imported recipe's other properties on the edited text", () => {
    const edited = recipeFromText(recipeToText(imported).replace('1 egg', '2 eggs'));
    expect(withExtras(edited, recipeExtras(imported))).toEqual({
      ...imported,
      recipeIngredient: ['2 eggs'],
    });
  });

  it("replaces the recipe's own other properties, and keeps an empty recipe empty", () => {
    expect(withExtras(imported, { cookTime: 'PT1M' })).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      recipeIngredient: ['1 egg'],
      recipeInstructions: [{ '@type': 'HowToStep', text: 'Fry.' }],
      cookTime: 'PT1M',
    });
    expect(withExtras(null, { prepTime: 'PT5M' })).toBeNull();
  });
});

describe('text to stored recipe', () => {
  it('reads the layout into yield, ingredients, steps and sections', () => {
    expect(
      recipeFromText(
        'Serves 4\n\nIngredients\n- 1 cup rice\n2 cups stock\n\nSteps\n1. Toast.\n\nFinish\n2) Simmer.\nStep 3: Rest.',
      ),
    ).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      recipeYield: 'Serves 4',
      recipeIngredient: ['1 cup rice', '2 cups stock'],
      recipeInstructions: [
        { '@type': 'HowToStep', text: 'Toast.' },
        {
          '@type': 'HowToSection',
          name: 'Finish',
          itemListElement: [
            { '@type': 'HowToStep', text: 'Simmer.' },
            { '@type': 'HowToStep', text: 'Rest.' },
          ],
        },
      ],
    });
  });

  it('takes either part alone, other heading words, and Windows line ends', () => {
    expect(recipeFromText('Ingredients:\r\n- 1 egg')).toMatchObject({
      recipeIngredient: ['1 egg'],
    });
    expect(recipeFromText('Method\n1. Mix.')).toMatchObject({
      recipeInstructions: [{ '@type': 'HowToStep', text: 'Mix.' }],
    });
    expect(recipeFromText('Makes 2 loaves\nDirections\n1. Bake.')).toMatchObject({
      recipeYield: 'Makes 2 loaves',
    });
  });

  it('is null for blank text', () => {
    expect(recipeFromText('')).toBeNull();
    expect(recipeFromText(' \n\t ')).toBeNull();
  });

  it.each([
    ['no layout at all', 'Marinate overnight.\nGrill 5 minutes a side.'],
    ['only a yield', 'Serves 4'],
    ['text before the parts', 'Grandma’s version\nIngredients\n- 1 egg'],
    ['an empty part', 'Ingredients\n\nSteps\n1. Mix.'],
    ['a note after the steps', 'Steps\n1. Mix.\nTip: chill it overnight'],
    ['a part twice', 'Steps\n1. Mix.\nSteps\n2. Bake.'],
    ['ingredients after steps', 'Steps\n1. Mix.\nIngredients\n- 1 egg'],
  ])('keeps text with %s whole, as free text', (_, text) => {
    expect(recipeFromText(`  ${text}\n`)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      recipeInstructions: text,
    });
  });

  it('shows free text exactly as written', () => {
    const text = 'Marinate overnight.\n\n  Grill 5 minutes a side.';
    expect(recipeToText(recipeFromText(text)!)).toBe(text);
  });

  it('every stored recipe it makes is valid against the contract', () => {
    for (const text of ['Serves 4\nIngredients\n- 1 egg', 'Steps\nA\n1. B', 'anything']) {
      const r = recipeFromText(text)!;
      expect(Recipe.parse(r)).toEqual(r);
    }
  });
});

describe('round trips', () => {
  it('stored → text → stored changes nothing, for every canned import', () => {
    for (const { recipe: data } of Object.values(fixtureLinkPreviews)) {
      const stored = data && recipeFromJsonLd(data);
      if (!stored) continue;
      expect(withExtras(recipeFromText(recipeToText(stored)), recipeExtras(stored))).toEqual(
        stored,
      );
    }
  });

  it('text in the layout is shown back tidied: bullets, numbers and spacing, yield as typed', () => {
    const typed =
      'serves 2\nIngredients:\n1 egg\n-   2 eggs\nmethod\n1. Whisk.\n1. Fry.\n\n\nTo serve\n7. Plate.';
    expect(recipeToText(recipeFromText(typed)!)).toBe(
      'serves 2\n\nIngredients\n- 1 egg\n- 2 eggs\n\nSteps\n1. Whisk.\n2. Fry.\n\nTo serve\n3. Plate.',
    );
  });
});
