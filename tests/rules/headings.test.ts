/** Parts of a recipe (design section 5): headings among a page's ingredients, and steps in sections. */
import { describe, expect, it } from 'vitest';
import { pageLines, withHeadings } from '../../src/shared/headings';
import { normalizeRecipe, recipeToText } from '../../src/shared/recipe';

const rolls = ['1/2 cup milk', '3 tbsp flour', '2 cups flour', '1 tsp salt', '1 cup sugar'];
const read = (ingredients: string[], html: string) => withHeadings(ingredients, pageLines(html));
const list = (...items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;

describe('headings among the ingredients', () => {
  it('names each group by the line above it, past footnotes, links and tick boxes', () => {
    const html = `<h2>Ingredients</h2><div><p>Tangzhong*</p>
      ${list('1/2 cup  milk', '▢ 3 tbsp <a href="/shop">flour</a>')}
      <div><p>*See "tips," below.</p></div></div>
      <div><p>Dough:</p>${list('2 cups flour', '1 tsp salt')}</div>
      <div><p>Filling</p>${list('1 cup sugar')}</div>`;
    expect(read(rolls, html)).toEqual([
      'Tangzhong:',
      '1/2 cup milk',
      '3 tbsp flour',
      'Dough:',
      '2 cups flour',
      '1 tsp salt',
      'Filling:',
      '1 cup sugar',
    ]);
  });

  it('leaves the first group unnamed when the line above it is of another kind', () => {
    const html = `<p>A cosy bake</p>${list(...rolls.slice(0, 4))}<h3>For the icing</h3>${list(rolls[4]!)}`;
    expect(read(rolls, html)).toEqual([...rolls.slice(0, 4), 'For the icing:', '1 cup sugar']);
  });

  it('reads an ingredient split over lines, and the list with headings when it is shown twice', () => {
    const html = `${list(...rolls)}<p>Story</p>
      <h4>Dough</h4><div>1/2 cup</div><div>milk</div>${list(...rolls.slice(1, 4))}
      <h4>Topping</h4>${list(rolls[4]!)}`;
    expect(read(rolls, html).filter((l) => l.endsWith(':'))).toEqual(['Dough:', 'Topping:']);
  });

  it.each([
    ['an ingredient is missing', list(...rolls.slice(0, 2)) + '<h4>Dough</h4>' + list(rolls[2]!)],
    ['they are in another order', '<h4>Dough</h4>' + list(...[...rolls].reverse())],
    ['there is nothing between them', '<h3>Ingredients</h3>' + list(...rolls)],
    ['the page is empty', ''],
    [
      'what is between them is no heading',
      list(...rolls.slice(0, 2)) +
        '<p>Advertisement</p>' +
        list(rolls[2]!) +
        '<p>Use good flour here.</p>' +
        list(rolls[3]!) +
        '<p>(optional)</p>' +
        list(rolls[4]!),
    ],
  ])('stays flat when %s', (_, html) => {
    expect(read(rolls, html)).toEqual(rolls);
  });

  it('leaves a list alone that already has headings', () => {
    const own = ['For the dough:', ...rolls];
    expect(read(own, `<p>For the dough:</p>${list(...rolls)}`)).toEqual(own);
  });
});

describe('steps that name the part they start', () => {
  const text = (...steps: string[]) =>
    recipeToText(
      normalizeRecipe({
        recipeInstructions: steps.map((s) => ({ '@type': 'HowToStep', text: s })),
      })!,
    );

  it('become sections, numbered straight through', () => {
    expect(
      text('Heat the oven.', 'To make the dough: Weigh it.', 'Mix.', 'For the icing: whisk: well.'),
    ).toBe(
      'Steps\n1. Heat the oven.\n\nTo make the dough\n2. Weigh it.\n3. Mix.\n\nFor the icing\n4. Whisk: well.',
    );
  });

  it('are left alone when there is only one, or the page has sections', () => {
    expect(text('Mix.', 'To serve: add lime.')).toBe('Steps\n1. Mix.\n2. To serve: add lime.');
    const own = normalizeRecipe({
      recipeInstructions: [
        {
          '@type': 'HowToSection',
          name: 'Cake',
          itemListElement: ['To make the dough: Mix.', 'To make the icing: Whisk.'],
        },
      ],
    })!;
    expect(recipeToText(own)).toContain('Cake\n1. To make the dough: Mix.');
  });
});
