/** The Ideas shelves (design 6.9): which dishes each shelf holds, and in what order. */
import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import { hasRecipeSource, ideaShelves, type IdeaCandidate } from '../../src/shared/rules';

const today = '2026-11-15';

let seq = 0;
function dish(
  name: string,
  over: Partial<Omit<IdeaCandidate, 'stats'>> & {
    average?: number | null;
    ratings?: number;
    cooked?: number;
    last?: string | null;
  } = {},
): IdeaCandidate {
  const { average = null, ratings = 0, cooked = 0, last = null, ...rest } = over;
  seq += 1;
  return {
    id: `d-${seq}`,
    name,
    createdAt: `2026-01-01T00:00:${String(seq).padStart(2, '0')}.000Z`,
    hasRecipe: false,
    planned: false,
    stats: { average, ratingCount: ratings, timesCooked: cooked, lastCooked: last },
    ...rest,
  };
}

const names = (list: IdeaCandidate[]) => list.map((d) => d.name);

describe('Most-loved', () => {
  it('holds dishes averaging 4.0 or more from at least 3 ratings, best first', () => {
    const shelves = ideaShelves(
      [
        dish('Just under', { average: 3.9, ratings: 9, cooked: 3, last: today }),
        dish('Exactly four', { average: 4, ratings: 3, cooked: 1, last: today }),
        dish('Too few ratings', { average: 5, ratings: 2, cooked: 1, last: today }),
        dish('Best', { average: 4.8, ratings: 9, cooked: 3, last: today }),
        dish('Tied, more ratings', { average: 4, ratings: 6, cooked: 2, last: today }),
      ],
      today,
    );
    expect(names(shelves['most-loved'])).toEqual(['Best', 'Tied, more ratings', 'Exactly four']);
  });
});

describe('Try something new', () => {
  it('holds never-cooked dishes with a recipe, newest first', () => {
    const shelves = ideaShelves(
      [
        dish('Older', { hasRecipe: true }),
        dish('No recipe'),
        dish('Cooked once', { hasRecipe: true, cooked: 1, last: today }),
        dish('Newer', { hasRecipe: true }),
      ],
      today,
    );
    expect(names(shelves['try-something-new'])).toEqual(['Newer', 'Older']);
  });

  it('counts recipe text, a link or a cookbook title as a recipe', () => {
    const none = { recipe: null, linkUrl: null, cookbookTitle: null };
    expect(hasRecipeSource(none)).toBe(false);
    expect(hasRecipeSource({ ...none, linkUrl: '  ' })).toBe(false);
    expect(hasRecipeSource({ ...none, linkUrl: 'https://example.com/r' })).toBe(true);
    expect(hasRecipeSource({ ...none, cookbookTitle: 'Made in India' })).toBe(true);
    expect(
      hasRecipeSource({
        ...none,
        recipe: {
          '@context': 'https://schema.org',
          '@type': 'Recipe',
          recipeInstructions: 'Grill it.',
        },
      }),
    ).toBe(true);
  });
});

describe('Bring it back', () => {
  it('holds dishes averaging over 3.0, last cooked more than 30 days ago, longest first', () => {
    const shelves = ideaShelves(
      [
        dish('Exactly 30 days', { average: 4, ratings: 3, cooked: 1, last: addDays(today, -30) }),
        dish('31 days', { average: 3.1, ratings: 1, cooked: 1, last: addDays(today, -31) }),
        dish('Exactly three', { average: 3, ratings: 3, cooked: 1, last: addDays(today, -90) }),
        dish('Long ago', { average: 4.5, ratings: 2, cooked: 2, last: addDays(today, -200) }),
        dish('Never rated', { cooked: 1, last: addDays(today, -60) }),
      ],
      today,
    );
    expect(names(shelves['bring-it-back'])).toEqual(['Long ago', '31 days']);
  });
});

describe('Your heavy rotation', () => {
  it('holds dishes cooked 3+ times averaging 3.0 or more, most made first', () => {
    const shelves = ideaShelves(
      [
        dish('Twice', { average: 5, ratings: 6, cooked: 2, last: today }),
        dish('Three, at 3.0', { average: 3, ratings: 6, cooked: 3, last: today }),
        dish('Often but disliked', { average: 2.9, ratings: 9, cooked: 9, last: today }),
        dish('Often, unrated', { cooked: 5, last: today }),
        dish('Most made', { average: 3.5, ratings: 9, cooked: 7, last: today }),
        dish('Three, better', { average: 4.2, ratings: 6, cooked: 3, last: today }),
      ],
      today,
    );
    expect(names(shelves['heavy-rotation'])).toEqual([
      'Most made',
      'Three, better',
      'Three, at 3.0',
    ]);
  });
});

describe('every shelf', () => {
  it('leaves off a dish planned for today or later, on every shelf', () => {
    const star = { average: 5, ratings: 9, cooked: 5, last: addDays(today, -40) };
    const shelves = ideaShelves(
      [
        dish('Planned', { ...star, planned: true }),
        dish('Planned new', { hasRecipe: true, planned: true }),
        dish('Free', star),
      ],
      today,
    );
    expect(names(shelves['most-loved'])).toEqual(['Free']);
    expect(names(shelves['bring-it-back'])).toEqual(['Free']);
    expect(names(shelves['heavy-rotation'])).toEqual(['Free']);
    expect(shelves['try-something-new']).toEqual([]);
  });

  it('holds at most 12 dishes', () => {
    const many = Array.from({ length: 20 }, (_, i) =>
      dish(`New ${String(i).padStart(2, '0')}`, { hasRecipe: true }),
    );
    const shelf = ideaShelves(many, today)['try-something-new'];
    expect(shelf).toHaveLength(12);
    expect(shelf[0]!.name).toBe('New 19');
  });
});
