/**
 * Dishes that need details (design section 5): no recipe text, nobody has
 * said the dish needs none, and not archived.
 */
import { describe, expect, it } from 'vitest';
import { buildFixtures } from '../../src/shared/fixtures';
import { needsDetails } from '../../src/shared/rules';
import type { Recipe } from '../../src/shared/types';
import { createViews, serverPhotoUrls } from '../../src/shared/views';

const base = { '@context': 'https://schema.org', '@type': 'Recipe' } as const;
const dish = (over: {
  recipe?: Recipe | null;
  noRecipeNeeded?: boolean;
  archivedAt?: string | null;
}) => ({ recipe: null, noRecipeNeeded: false, archivedAt: null, ...over });

describe('needsDetails', () => {
  it('a dish with no recipe needs details', () => {
    expect(needsDetails(dish({}))).toBe(true);
  });

  it('ingredients, steps or free text are each a recipe', () => {
    expect(needsDetails(dish({ recipe: { ...base, recipeIngredient: ['1 onion'] } }))).toBe(false);
    expect(
      needsDetails(
        dish({
          recipe: { ...base, recipeInstructions: [{ '@type': 'HowToStep', text: 'Stir.' }] },
        }),
      ),
    ).toBe(false);
    expect(needsDetails(dish({ recipe: { ...base, recipeInstructions: 'Grill them.' } }))).toBe(
      false,
    );
  });

  it('details alone are not a recipe', () => {
    expect(needsDetails(dish({ recipe: { ...base, totalTime: 'PT30M', author: 'A. Cook' } }))).toBe(
      true,
    );
  });

  it('not once someone has said it needs no recipe', () => {
    expect(needsDetails(dish({ noRecipeNeeded: true }))).toBe(false);
  });

  it('never an archived dish', () => {
    expect(needsDetails(dish({ archivedAt: '2026-12-01T00:00:00.000Z' }))).toBe(false);
  });
});

describe('needs details through the views, on the fixtures', () => {
  const today = '2026-11-10';
  const rows = buildFixtures(today);
  const views = createViews(rows, serverPhotoUrls);

  it('the Dishes list can show only the dishes that need details', () => {
    const needing = views.dishList({ needs: 'details', sort: 'name' }, today);
    const expected = rows.dishes.filter((d) => needsDetails(d)).map((d) => d.name);
    expect(needing.map((d) => d.name).sort()).toEqual([...expected].sort());
    expect(needing.every((d) => d.needsDetails)).toBe(true);
    expect(needing.map((d) => d.name)).toContain('Ravioli');
    // Marked as needing no recipe, and one with a recipe.
    expect(needing.map((d) => d.name)).not.toContain('Pot roast');
    expect(needing.map((d) => d.name)).not.toContain('Classic risotto');
  });

  it('search works within the view', () => {
    const found = views.dishList({ needs: 'details', q: 'ravi' }, today);
    expect(found.map((d) => d.name)).toEqual(['Ravioli']);
  });

  it('a dish says so on its page, on the list and on its cards on the Plan', () => {
    expect(views.dishDetail('d-ravioli', today)).toMatchObject({
      needsDetails: true,
      noRecipeNeeded: false,
    });
    expect(views.dishDetail('d-pot-roast', today)).toMatchObject({
      needsDetails: false,
      noRecipeNeeded: true,
    });
    const all = views.dishList({}, today);
    expect(all.find((d) => d.id === 'd-ravioli')!.needsDetails).toBe(true);
    expect(all.find((d) => d.id === 'd-risotto')!.needsDetails).toBe(false);
    const cards = views.plan(today, '2026-11-16', today).days.flatMap((d) => d.cooks);
    expect(cards.find((c) => c.dish.id === 'd-ravioli')!.dish.needsDetails).toBe(true);
    expect(cards.find((c) => c.dish.id === 'd-risotto')!.dish.needsDetails).toBe(false);
  });
});
