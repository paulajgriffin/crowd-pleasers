/** Discover (design section 5, Discover; 6.9): the rules and the shared views. */
import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import {
  buildFixtures,
  fixtureLinkPreviews,
  fixtureNewRecipePhotoUrls,
} from '../../src/shared/fixtures';
import {
  cleanFeedLink,
  DISCOVER_DAYS,
  discoverOrder,
  isCurrentNewRecipe,
  linkKey,
} from '../../src/shared/rules';
import type { FeedItemRow } from '../../src/shared/types';
import { createViews, serverPhotoUrls } from '../../src/shared/views';

const today = '2026-11-15';

describe('cleanFeedLink', () => {
  it('removes the fragment and tracking parameters, keeping the others', () => {
    expect(
      cleanFeedLink(
        'https://thewoksoflife.com/steak-soy-sauce/?adt_ei=*|EMAIL|*&utm_source=rss&page=2#comments',
      ),
    ).toBe('https://thewoksoflife.com/steak-soy-sauce/?page=2');
    expect(cleanFeedLink('https://www.nytimes.com/x.html?smid=fb&cmp=1&UTM_Medium=a')).toBe(
      'https://www.nytimes.com/x.html',
    );
  });

  it('refuses anything that is not an http(s) link', () => {
    expect(cleanFeedLink('javascript:alert(1)')).toBeNull();
    expect(cleanFeedLink('not a link')).toBeNull();
    expect(cleanFeedLink('')).toBeNull();
    expect(cleanFeedLink(null)).toBeNull();
  });
});

describe('linkKey', () => {
  it('ignores the scheme, www., the host case, a trailing slash and tracking', () => {
    const a = linkKey('https://www.SmittenKitchen.com/2026/10/pierogi/');
    expect(a).toBe('smittenkitchen.com/2026/10/pierogi');
    expect(linkKey('http://smittenkitchen.com/2026/10/pierogi?utm_source=x#top')).toBe(a);
  });

  it('keeps the path case and other parameters', () => {
    expect(linkKey('https://example.com/Recipe?id=4')).toBe('example.com/Recipe?id=4');
    expect(linkKey('https://example.com/recipe?id=4')).not.toBe(
      linkKey('https://example.com/Recipe?id=4'),
    );
  });
});

const item = (over: Partial<FeedItemRow>): FeedItemRow => ({
  id: 'n-1',
  householdId: 'h',
  source: 'smitten-kitchen',
  url: 'https://smittenkitchen.com/2026/11/pie/',
  feedTitle: 'pie',
  feedImageUrl: null,
  publishedAt: `${addDays(today, -1)}T12:00:00.000Z`,
  firstSeenAt: `${addDays(today, -1)}T13:00:00.000Z`,
  checkedAt: `${addDays(today, -1)}T13:00:00.000Z`,
  hasRecipe: true,
  preview: null,
  hiddenAt: null,
  ...over,
});

describe('isCurrentNewRecipe', () => {
  const none = new Set<string>();

  it('is current when read with a recipe, recent, not hidden and not saved', () => {
    expect(isCurrentNewRecipe(item({}), today, none)).toBe(true);
  });

  it('needs recipe data on the page', () => {
    expect(isCurrentNewRecipe(item({ hasRecipe: false }), today, none)).toBe(false);
  });

  it('stops after DISCOVER_DAYS, by the feed date, else when first seen', () => {
    const at = (days: number) => `${addDays(today, -days)}T12:00:00.000Z`;
    expect(isCurrentNewRecipe(item({ publishedAt: at(DISCOVER_DAYS) }), today, none)).toBe(true);
    expect(isCurrentNewRecipe(item({ publishedAt: at(DISCOVER_DAYS + 1) }), today, none)).toBe(
      false,
    );
    expect(
      isCurrentNewRecipe(
        item({ publishedAt: null, firstSeenAt: at(DISCOVER_DAYS + 1) }),
        today,
        none,
      ),
    ).toBe(false);
    expect(isCurrentNewRecipe(item({ publishedAt: null, firstSeenAt: at(2) }), today, none)).toBe(
      true,
    );
  });

  it('is not current once its source is off the list (The Guardian, removed 2026-11-26)', () => {
    expect(isCurrentNewRecipe(item({ source: 'guardian' }), today, none)).toBe(false);
    expect(isCurrentNewRecipe(item({ source: 'just-one-cookbook' }), today, none)).toBe(true);
  });

  it('is not current once hidden or once a dish links to it', () => {
    expect(isCurrentNewRecipe(item({ hiddenAt: today }), today, none)).toBe(false);
    const saved = new Set([linkKey('http://www.smittenkitchen.com/2026/11/pie')!]);
    expect(isCurrentNewRecipe(item({}), today, saved)).toBe(false);
  });
});

describe('discoverOrder', () => {
  const at = (day: number, source: string, id: string) =>
    item({ id, source, publishedAt: `${addDays(today, -day)}T12:00:00.000Z` });

  it('takes one from each source in turn, sources in the order of their newest', () => {
    const items = [
      at(1, 'nyt', 'nyt-1'),
      at(2, 'nyt', 'nyt-2'),
      at(3, 'nyt', 'nyt-3'),
      at(4, 'nyt', 'nyt-4'),
      at(10, 'sk', 'sk-1'),
      at(30, 'sk', 'sk-2'),
      at(2, 'ba', 'ba-1'),
    ];
    expect(discoverOrder(items).map((i) => i.id)).toEqual([
      'nyt-1',
      'ba-1',
      'sk-1',
      'nyt-2',
      'sk-2',
      'nyt-3',
      'nyt-4',
    ]);
  });

  it('keeps at most 12', () => {
    const many = Array.from({ length: 20 }, (_, i) => at(i % 5, `s${i % 3}`, `n-${i}`));
    expect(discoverOrder(many)).toHaveLength(12);
    expect(discoverOrder([])).toEqual([]);
  });
});

describe('views over the fixtures', () => {
  const rows = buildFixtures(today);
  const views = createViews(rows, serverPhotoUrls);

  it('puts the current new recipes on the Discover shelf, in turn by source', () => {
    const view = views.ideas(today);
    expect(view.discover.map((c) => c.name)).toEqual([
      'Sticky Miso Chicken',
      'Peposo (Peppery Beef Stew With Red Wine)',
      'Potato varenyky',
      'Hot Honey Brussels Sprouts',
      'Spiced Lentil Stew With Winter Squash',
      'Simple chicken tacos',
      'Anchovy-Garlic Pasta',
    ]);
    const peposo = view.discover[1]!;
    expect(peposo.source).toEqual({ key: 'nyt-cooking', name: 'NYT Cooking' });
    // The card opens the recipe on its site; NYT Cooking needs a subscription.
    expect(peposo.linkUrl).toBe(
      'https://cooking.nytimes.com/recipes/794263551-peposo-tuscan-beef-stew',
    );
    expect(peposo.subscription).toBe(true);
    expect(view.discover[0]!.subscription).toBe(false);
    expect(peposo.cover?.url).toBe(fixtureNewRecipePhotoUrls.peposo);
    expect(peposo.siteIcon).toBe('/photos/si-cooking-nytimes-com.png');
    expect(view.discover[0]!.cover).toBeNull();
  });

  it('leaves out the roundup, the hidden, the old and the saved one', () => {
    const names = views.ideas(today).discover.map((c) => c.name);
    for (const gone of ['Thanksgiving', 'Pecan', 'Apple', 'black bean']) {
      expect(names.some((n) => n.includes(gone))).toBe(false);
    }
  });

  it('keeps no recipe for a new recipe; its page has it', () => {
    for (const f of rows.feedItems) expect(f.preview).not.toHaveProperty('recipe');
    const peposo = rows.feedItems.find((f) => f.id === 'n-peposo')!;
    const page = fixtureLinkPreviews[peposo.url]!;
    expect(page.title).toBe('Peposo (Peppery Beef Stew With Red Wine)');
    expect(page.recipe).toMatchObject({
      recipeIngredient: expect.arrayContaining(['1 bottle Chianti']),
    });
    // A dish's own page wins over the new recipe's (the saved Black bean soup).
    expect(
      fixtureLinkPreviews[
        'https://smittenkitchen.com/2010/01/black-bean-soup-toasted-cumin-seed-crema/'
      ]!.title,
    ).toBe('Black bean soup + toasted cumin seed crema');
  });

  it('falls back to the feed title and image when the page gave none', () => {
    const one = createViews(
      {
        ...rows,
        feedItems: [
          item({
            feedTitle: 'Plain pie',
            feedImageUrl: 'https://example.com/pie.jpg',
            preview: { title: null, imageUrl: null },
          }),
        ],
      },
      serverPhotoUrls,
    );
    const [card] = one.ideas(today).discover;
    expect(card?.name).toBe('Plain pie');
    expect(card?.cover?.url).toBe('https://example.com/pie.jpg');
  });
});
