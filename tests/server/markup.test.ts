/** Recipes marked up in a page's HTML: microdata and h-recipe (design section 9, Link preview). */
import { describe, expect, it } from 'vitest';
import { parsePreview } from '../../src/server/link-preview';
import { microdataItems, microformatItems } from '../../src/server/markup';
import { recipeFromJsonLd, recipeToText } from '../../src/shared/recipe';

const page = new URL('https://recipes.example/galette/');
const recipeText = (html: string) => {
  const r = parsePreview(html, page).recipe;
  return r && recipeToText(r);
};

describe('microdataItems', () => {
  it('reads items, their properties and nested items', () => {
    expect(
      microdataItems(`
        <div itemscope itemtype="https://schema.org/Recipe">
          <h2 itemprop="name">Galette</h2>
          <meta itemprop="recipeYield" content="4">
          <ul><li itemprop="recipeIngredient">1 cup flour<li itemprop="recipeIngredient">1 egg</ul>
          <div itemprop="author" itemscope itemtype="https://schema.org/Person">
            <span itemprop="name">Someone</span>
          </div>
          <img itemprop="image" src="/g.jpg">
        </div>`),
    ).toEqual([
      {
        '@type': 'https://schema.org/Recipe',
        name: 'Galette',
        recipeYield: '4',
        recipeIngredient: ['1 cup flour', '1 egg'],
        author: { '@type': 'https://schema.org/Person', name: 'Someone' },
        image: '/g.jpg',
      },
    ]);
  });

  it('breaks lines at block elements inside a value', () => {
    const [item] = microdataItems(
      `<div itemscope itemtype="http://schema.org/Recipe"><div itemprop="recipeInstructions">
         <p><b>Make dough:</b> Mix.</p><p>Chill.<br>Roll.</p></div></div>`,
    );
    expect(
      String(item!.recipeInstructions)
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    ).toEqual(['Make dough: Mix.', 'Chill.', 'Roll.']);
  });

  it('copes with stray end tags, unclosed elements and tags in comments and scripts', () => {
    const items = microdataItems(`
      </p></span>
      <div itemscope itemtype="https://schema.org/Recipe">
        <!-- <li itemprop="recipeIngredient">commented</li> -->
        <script>document.write('<li itemprop="recipeIngredient">scripted</li>')</script>
        <ul><li itemprop="recipeIngredient">1 egg</p>
        <li itemprop="recipeIngredient">a &lt; b &amp; c
      `);
    expect(items.map((i) => i['@type'])).toEqual(['https://schema.org/Recipe']);
    // Values are raw text; the recipe formatter decodes and trims them.
    expect((items[0]!.recipeIngredient as string[]).map((v) => v.trim())).toEqual([
      '1 egg',
      'a &lt; b &amp; c',
    ]);
  });

  it('closes <p> at a block start, and never lets a stray </p> close the block around it', () => {
    // WordPress output: a <p> left open before the block, a stray </p> inside it.
    const [item] = microdataItems(
      `<div itemscope itemtype="https://schema.org/Recipe"><p><div itemprop="recipeInstructions"><b>Dough:</b> Mix.</p>
       <p><b>Filling:</b> Stir.</p></div><span itemprop="name">Galette</span></div>`,
    );
    expect(item!.name).toBe('Galette');
    expect(
      String(item!.recipeInstructions)
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    ).toEqual(['Dough: Mix.', 'Filling: Stir.']);
  });

  it('gives each separate item, and nothing for a page without microdata', () => {
    expect(microdataItems('<p itemprop="name">no item</p><div>plain</div>')).toEqual([]);
    expect(
      microdataItems(
        '<div itemscope itemtype="https://schema.org/WebPage"></div><div itemscope itemtype="https://schema.org/Recipe"></div>',
      ).map((i) => i['@type']),
    ).toEqual(['https://schema.org/WebPage', 'https://schema.org/Recipe']);
  });
});

describe('microdata recipes in the link preview', () => {
  const marked = `<div itemscope itemtype="https://schema.org/Recipe">
      <li itemprop="recipeYield"><strong>Servings: </strong>Serves 4 to 6 as a main</li>
      <li itemprop="recipeIngredient">1 1/4 cups (160 grams) flour</li>
      <li itemprop="recipeIngredient">1/4 teaspoon salt</li></div>`;

  it('imports what is marked up: yield and ingredients', () => {
    expect(recipeText(marked)).toBe(
      'Serves 4 to 6 as a main\n\nIngredients\n- 1 1/4 cups (160 grams) flour\n- 1/4 teaspoon salt',
    );
  });

  it('imports marked-up steps, as one block or as HowToSteps', () => {
    expect(
      recipeText(`<div itemscope itemtype="https://schema.org/Recipe">
        <span itemprop="recipeIngredient">1 egg</span>
        <ol itemprop="recipeInstructions"><li>Whisk &amp; season.</li><li>Fry.</li></ol></div>`),
    ).toBe('Ingredients\n- 1 egg\n\nSteps\n1. Whisk & season.\n2. Fry.');
    expect(
      recipeText(`<div itemscope itemtype="https://schema.org/Recipe">
        <div itemprop="recipeInstructions" itemscope itemtype="https://schema.org/HowToStep">
          <span itemprop="text">Whisk.</span></div>
        <div itemprop="recipeInstructions" itemscope itemtype="https://schema.org/HowToStep">
          <span itemprop="text">Fry.</span></div></div>`),
    ).toBe('Steps\n1. Whisk.\n2. Fry.');
  });

  it('the stored shape is the same whichever way a page publishes it', () => {
    expect(parsePreview(marked, page).recipe).toEqual(
      recipeFromJsonLd({
        '@type': 'Recipe',
        recipeYield: 'Servings: Serves 4 to 6 as a main',
        recipeIngredient: ['1 1/4 cups (160 grams) flour', '1/4 teaspoon salt'],
      }),
    );
  });
});

describe('microformatItems (h-recipe)', () => {
  it('maps h-recipe to a schema.org Recipe, reading attributes where the prefix says', () => {
    expect(
      microformatItems(`
        <article class="h-recipe">
          <h1 class="p-name">Toast</h1>
          <span class="p-yield">2 slices</span>
          <ul><li class="p-ingredient">2 slices bread<li class="p-ingredient">Butter</ul>
          <div class="e-instructions"><p>Toast the bread.</p><p>Butter it.</p></div>
          <a class="u-url" href="https://recipes.example/toast">link</a>
          <time class="dt-published" datetime="2013-08-01">August 1</time>
          <img class="u-photo p-featured" src="/toast.jpg" alt="Toast">
          <div class="p-author h-card"><span class="p-name">Someone</span></div>
        </article>
        <div class="h-card"><span class="p-name">Sidebar person</span></div>`),
    ).toEqual([
      {
        '@type': 'Recipe',
        name: 'Toast',
        recipeYield: '2 slices',
        recipeIngredient: ['2 slices bread', 'Butter'],
        recipeInstructions: expect.stringMatching(/^\s*Toast the bread\.\s*\n+\s*Butter it\./),
      },
      { '@type': 'h-card', name: 'Sidebar person' },
    ]);
  });

  it('ignores the older hRecipe classes and plain class names', () => {
    expect(
      microformatItems(
        '<div class="hrecipe"><span class="fn">Toast</span><li class="ingredient">Bread</li></div><p class="p-name">no item</p>',
      ),
    ).toEqual([]);
  });
});

describe('choosing among JSON-LD, microdata and h-recipe', () => {
  // A Jetpack recipe card, as on older Smitten Kitchen posts: microdata for
  // the yield and ingredients, h-recipe classes for those and the steps too.
  const jetpack = `
    <div class="hrecipe h-recipe jetpack-recipe" itemscope itemtype="https://schema.org/Recipe">
      <h3 class="p-name" itemprop="name">Burst Tomato Galette</h3>
      <ul><li class="p-yield yield" itemprop="recipeYield"><strong>Servings: </strong>Serves 4 to 6 as a main</li></ul>
      <div class="jetpack-recipe-ingredients"><ul>
        <h5>Pastry</h5><li class="p-ingredient ingredient" itemprop="recipeIngredient">1 1/4 cups (160 grams) flour</li>
        <h5>Filling</h5><li class="p-ingredient ingredient" itemprop="recipeIngredient">3 cups cherry tomatoes</li>
      </ul></div>
      <div class="jetpack-recipe-directions e-instructions"><b>Make dough:</b> Whisk the flour.</p>
      <p><b>Make filling:</b> Burst the tomatoes.</p></div>
    </div>`;

  it('takes h-recipe when it is the only one with steps', () => {
    expect(recipeText(jetpack)).toBe(
      'Serves 4 to 6 as a main\n\nIngredients\n- Pastry:\n- 1 1/4 cups (160 grams) flour\n- Filling:\n- 3 cups cherry tomatoes\n\nSteps\n1. Make dough: Whisk the flour.\n2. Make filling: Burst the tomatoes.',
    );
  });

  it('takes a complete JSON-LD recipe over the rest', () => {
    const jsonLd = `<script type="application/ld+json">{"@type": "Recipe", "recipeIngredient": ["1 egg"], "recipeInstructions": "Fry."}</script>`;
    expect(recipeText(jsonLd + jetpack)).toBe('Ingredients\n- 1 egg\n\nSteps\n1. Fry.');
  });

  it('with no complete recipe anywhere, takes the first partial one, in order', () => {
    const jsonLdIngredients = `<script type="application/ld+json">{"@type": "Recipe", "recipeIngredient": ["from JSON-LD"]}</script>`;
    const microdataOnly = `<div itemscope itemtype="https://schema.org/Recipe"><span itemprop="recipeIngredient">from microdata</span></div>`;
    const hRecipeSteps = `<div class="h-recipe"><p class="e-instructions">From h-recipe.</p></div>`;
    expect(recipeText(jsonLdIngredients + microdataOnly + hRecipeSteps)).toBe(
      'Ingredients\n- from JSON-LD',
    );
    expect(recipeText(microdataOnly + hRecipeSteps)).toBe('Ingredients\n- from microdata');
    expect(recipeText(hRecipeSteps)).toBe('Steps\n1. From h-recipe.');
  });
});
