/**
 * The recipe sources Discover reads (design section 9, "Recipe sources"): a
 * fixed list, the same for every household. Which sites are on it, which are
 * not, and why, is recorded in the design doc; change the two together.
 */

export interface RecipeSource {
  /** Stored on every feed_item row; never change one once used. */
  key: string;
  /** As shown on cards: "Smitten Kitchen · 3 days ago". */
  name: string;
  /** The site's home page; its host is the site key for its icon (design section 5). */
  site: string;
  feed: string;
  /** Only links whose path matches count (Bon Appétit's feed mixes in galleries). */
  paths?: RegExp;
  /** Reading the recipe on the site needs a subscription: Discover saves it without its recipe (design 6.9). */
  subscription?: boolean;
}

export const RECIPE_SOURCES: readonly RecipeSource[] = [
  {
    key: 'nyt-cooking',
    name: 'NYT Cooking',
    site: 'https://cooking.nytimes.com/',
    feed: 'https://cooking.nytimes.com/next/api/v1/rss/recipes',
    subscription: true,
  },
  {
    key: 'smitten-kitchen',
    name: 'Smitten Kitchen',
    site: 'https://smittenkitchen.com/',
    feed: 'https://smittenkitchen.com/feed/',
  },
  {
    key: 'bon-appetit',
    name: 'Bon Appétit',
    site: 'https://www.bonappetit.com/',
    feed: 'https://www.bonappetit.com/feed/recipes-rss-feed/rss',
    paths: /^\/recipe\//,
  },
  {
    key: 'recipetin-eats',
    name: 'RecipeTin Eats',
    site: 'https://www.recipetineats.com/',
    feed: 'https://www.recipetineats.com/feed/',
  },
  {
    key: 'woks-of-life',
    name: 'The Woks of Life',
    site: 'https://thewoksoflife.com/',
    feed: 'https://thewoksoflife.com/feed/',
  },
  {
    // Added 2026-11-26, when The Guardian ('guardian') was removed.
    key: 'just-one-cookbook',
    name: 'Just One Cookbook',
    site: 'https://www.justonecookbook.com/',
    feed: 'https://www.justonecookbook.com/feed/',
  },
];

const byKey = new Map(RECIPE_SOURCES.map((s) => [s.key, s]));

export function recipeSource(key: string): RecipeSource | undefined {
  return byKey.get(key);
}
