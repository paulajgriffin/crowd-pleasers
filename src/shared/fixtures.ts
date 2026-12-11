/**
 * The development dataset from design section 10, with dates relative to today.
 * Feeds both the fake Api (mockup) and the database seed, so they always match.
 *
 * It covers every screen state: about two weeks of history with varied ratings
 * and comments, a dish with a split verdict (Shrimp tacos: 5, 5, 2), a past cook
 * with no feedback (Shakshuka), three dishes tonight, a never-cooked dish
 * (Lemon pasta), dishes with and without photos, and a planned week ahead.
 *
 * For the Plan's suggested dishes (design section 5, Suggestions; section 10)
 * it has each kind of reason, seven dishes in all so that "more suggested"
 * shows: three never-made dishes added in the last few days (Lemon pasta, Miso
 * salmon, Red lentil dal); three that share a fresh food with a dish planned
 * this week (Mac and cheese, Lamb kofta, Shrimp tacos); and one well rated and
 * last had five weeks ago (Pot roast).
 *
 * Photos are hotlinked from Wikimedia Commons and Flickr for development only.
 * Each is its photographer's, under the license named (the README credits them too):
 *   Black bean soup with avocado salsa — psrobin (Flickr), CC BY-SA 2.0
 *   Risotto Champignons — PixelBrûlé, CC BY-SA 4.0
 *   Baked cheesecake with raspberries and blueberries — zingyyellow, CC BY 2.0
 *   Homemade Hamburger — Håkan Dahlström (Flickr), CC BY 2.0
 *   Spinach and ricotta ravioli — Rool Paap (Flickr), CC BY 2.0
 *   Shrimp tacos, El Dorado Kitchen — Sarah Stierch (Missvain), CC BY 4.0
 *   Shakshuka — Joy (joyosity, Flickr), CC BY 2.0
 *   Chicken makhani — stu_spivack, CC BY-SA 2.0
 *   American pot roast — Mark Miller, CC BY-SA 4.0
 *   Macaroni and cheese (2) (cropped) — Sumeet Jain, CC BY-SA 2.0
 *   Miso salmon, roasted broccoli, burned lemon — Neeta Lind (Flickr), CC BY 2.0
 *   Beef stew with small potato dumplings and carrots — Clemens v. Vogelsang (Flickr), CC BY 2.0
 *   Varenyky with Potatoes — DemieK07, CC BY-SA 4.0
 *   Roasted Brussels Sprouts with Kumquats — Kelly Sue, CC BY-SA 2.0
 *   Apple cake with vanilla ice cream — W.carter, CC0
 *
 * Site icons (design section 5) are the sites' own favicons, hotlinked the same way.
 *
 * New recipes (design section 5, Discover) use real links from the sources'
 * feeds, with short made-up recipes on canned pages, so the Discover shelf has
 * cards, and saving them works, without a network (design section 10).
 */
import { addDays } from './dates';
import { recipeFromText } from './recipe';
import { assignTags, starterTagRows } from './tags';
import type { Rows } from './views';
import type {
  CookRow,
  DishRow,
  FeedbackRow,
  FeedItemRow,
  IsoDate,
  PersonRow,
  PhotoRow,
  SiteRow,
} from './types';

export const FIXTURE_HOUSEHOLD_ID = 'h-home';

const commons = (path: string) =>
  `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}/1280px-${path.split('/').at(-1)}`;
/** A Flickr photo at its 1024px size. */
const flickr = (path: string) => `https://live.staticflickr.com/${path}_b.jpg`;

export const fixturePhotoUrls = {
  soup: flickr('7163/6421363773_ba2c7d5ae2'),
  risotto: commons('a/ad/Risotto_Champignons.jpg'),
  cheesecake: commons('e/ea/Baked_cheesecake_with_raspberries_and_blueberries.jpg'),
  burger: flickr('7474/16175781631_9ff61f6a20'),
  ravioli: flickr('2638/4073129072_b0021864f9'),
  tacos: commons('0/03/Shrimp_tacos_-_El_Dorado_Kitchen_-_Sarah_Stierch.jpg'),
  shakshuka: flickr('2904/14288758258_1618f86a44'),
  makhani: commons('3/3c/Chicken_makhani.jpg'),
  potRoast: commons('b/be/American_pot_roast.jpg'),
  mac: commons('8/8f/Macaroni_and_cheese_%282%29_%28cropped%29.jpg'),
  salmon: flickr('8781/28363516891_2795e54599'),
};

/** Photos of the fixture new recipes (Discover); the seed does not store these. */
export const fixtureNewRecipePhotoUrls = {
  peposo: flickr('2761/4311612078_b04e25ed60'),
  varenyky: commons('b/b2/Varenyky_with_Potatoes_-_2026_-02.jpg'),
  sprouts: commons('5/5b/Roasted_Brussels_Sprouts_with_Kumquats.jpg'),
  appleCake: commons('a/a6/Apple_cake_with_vanilla_ice_cream_2.jpg'),
};

/**
 * The icon of each site the fixture links use, by site key (design section 5,
 * Site icons). The fake shows these; the seed downloads and stores them.
 */
export const fixtureSiteIconUrls: Record<string, string> = {
  'smittenkitchen.com':
    'https://i0.wp.com/smittenkitchen.com/wp-content/uploads//2017/09/cropped-smitten-kitchen-logo_no_text.jpg?fit=192%2C192&quality=89&ssl=1',
  'seriouseats.com': 'https://www.seriouseats.com/favicon.ico',
  // Sources of the fixture new recipes (Discover).
  'cooking.nytimes.com': 'https://cooking.nytimes.com/favicon.ico',
  'bonappetit.com': 'https://www.bonappetit.com/favicon.ico',
};

interface CannedPreview {
  title: string;
  pageTitle?: string;
  imageUrl: string | null;
  recipe: Record<string, unknown> | null;
}

/**
 * Canned link previews for the seed dishes' links: the dish name the preview
 * gives, an image and the page's schema.org Recipe data (short made-up recipes
 * in the shapes real sites use). `pageTitle` is the page's own `og:title` when
 * it is not already the dish name. `fixtureLinkPreviews` (below) adds the new
 * recipes' pages.
 */
const dishLinkPreviews: Record<string, CannedPreview> = {
  'https://smittenkitchen.com/2010/01/black-bean-soup-toasted-cumin-seed-crema/': {
    title: 'Black bean soup + toasted cumin seed crema',
    imageUrl: fixturePhotoUrls.soup,
    // One block of instructions, a bare number for the yield.
    recipe: {
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: 'Black bean soup + toasted cumin seed crema',
      recipeYield: 6,
      recipeIngredient: [
        '1 pound dried black beans',
        '2 tablespoons olive oil',
        '1 large onion, chopped',
        '1 teaspoon cumin seeds',
        '1/2 cup sour cream',
      ],
      recipeInstructions:
        'Soak the beans overnight and drain.\nSoften the onion in the oil, add the beans and cover with water.\nSimmer until tender, about 2 hours, then blend half.\nToast the cumin seeds and stir them into the sour cream.',
    },
  },
  'https://www.seriouseats.com/classic-risotto-recipe-8347844': {
    // The page title says "Recipe"; the recipe data's name is just the dish.
    title: 'Classic Risotto',
    pageTitle: 'Classic Risotto Recipe',
    imageUrl: fixturePhotoUrls.risotto,
    // HowToSteps inside a @graph, with the yield as ["4", "4 servings"], and
    // other properties (kept, design section 5): an author given by @id
    // elsewhere in the graph, and reviews, which are not kept.
    recipe: {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebPage', '@id': '#webpage', name: 'Classic Risotto Recipe' },
        { '@type': 'Person', '@id': '#author', name: 'A. Cook', url: '#about' },
        {
          '@type': ['Recipe', 'NewsArticle'],
          name: 'Classic Risotto',
          mainEntityOfPage: { '@id': '#webpage' },
          author: { '@id': '#author' },
          prepTime: 'PT10M',
          cookTime: 'PT30M',
          recipeCuisine: 'Italian',
          nutrition: { '@type': 'NutritionInformation', calories: '520 kcal' },
          aggregateRating: { '@type': 'AggregateRating', ratingValue: '4.8', ratingCount: '212' },
          review: [
            {
              '@type': 'Review',
              author: { '@type': 'Person', name: 'A reader' },
              reviewBody: 'Lovely.',
            },
          ],
          recipeYield: ['4', '4 servings'],
          recipeIngredient: [
            '6 cups chicken stock',
            '2 tablespoons butter',
            '1 shallot, minced',
            '1 1/2 cups arborio rice',
            '1/2 cup dry white wine',
            '1 ounce Parmesan, grated',
          ],
          recipeInstructions: [
            { '@type': 'HowToStep', text: 'Warm the stock in a saucepan.' },
            { '@type': 'HowToStep', text: 'Melt the butter and soften the shallot.' },
            { '@type': 'HowToStep', text: 'Toast the rice for 2 minutes, then add the wine.' },
            {
              '@type': 'HowToStep',
              text: 'Add the stock a ladle at a time, stirring, until the rice is creamy.',
            },
            { '@type': 'HowToStep', text: 'Stir in the Parmesan and serve at once.' },
          ],
        },
      ],
    },
  },
  'https://smittenkitchen.com/2010/04/new-york-cheesecake/': {
    title: 'New York cheesecake',
    imageUrl: fixturePhotoUrls.cheesecake,
    // HowToSections for the crust and the filling.
    recipe: {
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: 'New York cheesecake',
      recipeYield: '1 10-inch cheesecake',
      recipeIngredient: [
        '1 1/2 cups graham cracker crumbs',
        '6 tablespoons butter, melted',
        '2 pounds cream cheese',
        '1 cup sugar',
        '4 eggs',
      ],
      recipeInstructions: [
        {
          '@type': 'HowToSection',
          name: 'Crust',
          itemListElement: [
            { '@type': 'HowToStep', text: 'Mix the crumbs and butter.' },
            { '@type': 'HowToStep', text: 'Press into the springform and chill.' },
          ],
        },
        {
          '@type': 'HowToSection',
          name: 'Filling',
          itemListElement: [
            { '@type': 'HowToStep', text: 'Beat the cream cheese and sugar until smooth.' },
            { '@type': 'HowToStep', text: 'Beat in the eggs one at a time.' },
            { '@type': 'HowToStep', text: 'Pour over the crust and bake in a water bath.' },
          ],
        },
      ],
    },
  },
  // A page with a title but no image and no recipe data.
  'https://smittenkitchen.com/2013/08/burst-tomato-galette-with-corn-and-zucchini/': {
    title: 'Burst tomato galette with corn and zucchini',
    imageUrl: null,
    recipe: null,
  },
};

type DishSeed = Omit<
  DishRow,
  'householdId' | 'createdAt' | 'updatedAt' | 'archivedAt' | 'tagsAssignedAt'
> & {
  photo?: keyof typeof fixturePhotoUrls;
  /**
   * Days relative to today that the dish was added: -1 is yesterday. Left
   * out, it was added with the household, months back.
   */
  added?: number;
};

const blank = {
  linkUrl: null,
  cookbookTitle: null,
  cookbookPage: null,
  recipe: null,
  notes: null,
};

const dishSeeds: DishSeed[] = [
  {
    ...blank,
    id: 'd-soup',
    name: 'Black bean soup with toasted cumin seed crema',
    linkUrl: 'https://smittenkitchen.com/2010/01/black-bean-soup-toasted-cumin-seed-crema/',
    photo: 'soup',
    // Imported from its page, so the Groceries tab (design 6.11) has a list.
    recipe: recipeFromText(
      'Serves 6\n\nIngredients\n- 1 pound dried black beans\n- 2 tablespoons olive oil\n- 1 large onion, chopped\n- 1 teaspoon cumin seeds\n- 1/2 cup sour cream\n\nSteps\n1. Soak the beans overnight and drain.\n2. Soften the onion in the oil, add the beans and cover with water.\n3. Simmer until tender, about 2 hours, then blend half.\n4. Toast the cumin seeds and stir them into the sour cream.',
    ),
  },
  {
    ...blank,
    id: 'd-risotto',
    name: 'Classic risotto',
    linkUrl: 'https://www.seriouseats.com/classic-risotto-recipe-8347844',
    notes: 'Warm the stock first. Parmesan at the very end, off the heat.',
    recipe: recipeFromText(
      'Serves 4\n\nIngredients\n- 6 cups chicken stock\n- 2 tablespoons butter\n- 1 shallot, minced\n- 1 1/2 cups arborio rice\n- 1/2 cup dry white wine\n- 1 ounce Parmesan, grated\n\nSteps\n1. Warm the stock in a saucepan.\n2. Melt the butter and soften the shallot.\n3. Toast the rice for 2 minutes, then add the wine.\n4. Add the stock a ladle at a time, stirring, until the rice is creamy.\n5. Stir in the Parmesan off the heat.',
    ),
  },
  {
    ...blank,
    id: 'd-cheesecake',
    name: 'New York cheesecake',
    linkUrl: 'https://smittenkitchen.com/2010/04/new-york-cheesecake/',
    notes:
      'Scale down by 80%. Use 10-inch springform; cook time with bain-marie is about 30 minutes.',
    photo: 'cheesecake',
  },
  {
    ...blank,
    id: 'd-galette',
    name: 'Burst tomato galette with corn and zucchini',
    linkUrl: 'https://smittenkitchen.com/2013/08/burst-tomato-galette-with-corn-and-zucchini/',
  },
  {
    ...blank,
    id: 'd-burgers',
    name: 'Hamburgers',
    photo: 'burger',
    // Typed in by hand; shares the onion and olive oil with the soup on the Groceries tab.
    recipe: recipeFromText(
      'Serves 4\n\nIngredients\n- 1 1/2 pounds ground beef\n- 4 hamburger buns\n- 4 slices cheddar\n- 1 onion, sliced\n- 1 tomato, sliced\n- Lettuce leaves\n- 1 tablespoon olive oil\n- Kosher salt and black pepper\n\nSteps\n1. Shape the beef into 4 patties and season well.\n2. Grill 4 minutes a side, adding the cheese for the last minute.\n3. Toast the buns and build the burgers.',
    ),
  },
  {
    ...blank,
    id: 'd-chicken',
    name: 'Grilled chicken thighs',
    // Free text, in no particular layout: stored whole and shown as written.
    recipe: recipeFromText(
      'Marinate 2 lb boneless thighs in olive oil, lemon, garlic, oregano, salt.\nAt least 1 hour, up to overnight.\n\nGrill over medium-high, 5–6 minutes a side.',
    ),
  },
  { ...blank, id: 'd-ravioli', name: 'Ravioli', photo: 'ravioli' },
  {
    ...blank,
    id: 'd-tacos',
    name: 'Shrimp tacos',
    cookbookTitle: 'Salt, Fat, Acid, Heat',
    cookbookPage: '312',
    // Suggested for the sour cream it shares with tonight's soup (design section 5, Suggestions).
    recipe: recipeFromText(
      'Serves 4\n\nIngredients\n- 1 pound shrimp, peeled\n- 8 corn tortillas\n- 2 cups shredded red cabbage\n- 1/2 cup sour cream\n- 1 lime\n\nSteps\n1. Sear the shrimp in a hot pan, 2 minutes a side.\n2. Warm the tortillas and fill them with the shrimp and cabbage.\n3. Finish with the sour cream and a squeeze of lime.',
    ),
  },
  { ...blank, id: 'd-shakshuka', name: 'Shakshuka', photo: 'shakshuka' },
  {
    ...blank,
    id: 'd-makhani',
    name: 'Chicken makhani',
    cookbookTitle: 'Made in India',
    cookbookPage: '142-3',
  },
  { ...blank, id: 'd-gnocchi', name: 'Sheet-pan gnocchi with sausage' },
  // Older favourites and untried recipes, so every Ideas shelf (design 6.9) has dishes.
  // Pot roast is also the suggested dish that is liked and rested: well rated,
  // last had five weeks ago (design section 5, Suggestions).
  { ...blank, id: 'd-pot-roast', name: 'Pot roast', photo: 'potRoast' },
  {
    ...blank,
    id: 'd-kofta',
    name: 'Lamb kofta',
    // Suggested for the onion it shares with the soup and the burgers.
    recipe: recipeFromText(
      'Serves 4\n\nIngredients\n- 1 pound ground lamb\n- 1 small onion, grated\n- 1/4 cup chopped mint\n- 2 cloves garlic, minced\n- 1 teaspoon ground cumin\n- Kosher salt\n\nSteps\n1. Mix everything and shape it onto skewers.\n2. Grill over high heat, turning, about 8 minutes.',
    ),
  },
  {
    ...blank,
    id: 'd-mac',
    name: 'Mac and cheese',
    photo: 'mac',
    // Suggested for two foods: the burgers' cheddar and the risotto's butter.
    recipe: recipeFromText(
      'Serves 6\n\nIngredients\n- 1 pound macaroni\n- 12 ounces cheddar, grated\n- 4 tablespoons butter\n- 1/4 cup flour\n- 3 cups milk\n- 1/2 cup panko\n\nSteps\n1. Boil the macaroni until just tender.\n2. Melt the butter, stir in the flour, then whisk in the milk until thick.\n3. Melt in the cheddar, fold in the macaroni, top with the panko and bake until golden.',
    ),
  },
  // The three never-made dishes were added in the last few days, so each is
  // suggested as "Added…" (design section 5, Suggestions).
  {
    ...blank,
    id: 'd-dal',
    name: 'Red lentil dal',
    cookbookTitle: 'Made in India',
    cookbookPage: '88',
    added: -9,
  },
  {
    ...blank,
    id: 'd-salmon',
    name: 'Miso salmon',
    photo: 'salmon',
    added: -4,
    recipe: recipeFromText(
      'Serves 4\n\nIngredients\n- 4 salmon fillets\n- 3 tablespoons white miso\n- 1 tablespoon honey\n\nSteps\n1. Whisk the miso and honey.\n2. Spread over the salmon and roast at 425°F for 12 minutes.',
    ),
  },
  {
    ...blank,
    id: 'd-lemon-pasta',
    name: 'Lemon pasta',
    notes: 'Saw this on a menu; want to try it.',
    added: -1,
  },
];

/** [personId, stars | null, comment?, madeIt?] */
type Fb = [string, number | null, string?, boolean?];

interface CookSeed {
  id: string;
  dishId: string;
  /** Days relative to today: -1 is yesterday. */
  offset: number;
  feedback?: Fb[];
  photos?: (keyof typeof fixturePhotoUrls)[];
}

const P = 'p-penny';
const T = 'p-theo';
const H = 'p-hana';

const cookSeeds: CookSeed[] = [
  // One to three months back, before the Plan's Earlier range reaches.
  {
    id: 'c-o1',
    dishId: 'd-pot-roast',
    offset: -100,
    feedback: [
      [P, 5, '', true],
      [T, 4],
      [H, 5],
    ],
  },
  {
    id: 'c-o2',
    dishId: 'd-mac',
    offset: -80,
    feedback: [
      [P, 4, '', true],
      [T, 4],
      [H, 3],
    ],
  },
  {
    id: 'c-o3',
    dishId: 'd-pot-roast',
    offset: -75,
    feedback: [
      [P, 4, 'Needed another hour', true],
      [T, 5],
      [H, 4],
    ],
  },
  {
    id: 'c-o4',
    dishId: 'd-pot-roast',
    offset: -55,
    feedback: [
      [P, 5],
      [T, 4],
      [H, 5, '', true],
    ],
  },
  {
    id: 'c-o5',
    dishId: 'd-mac',
    offset: -50,
    feedback: [
      [P, 4],
      [T, 4, '', true],
      [H, 3],
    ],
  },
  {
    id: 'c-o6',
    dishId: 'd-kofta',
    offset: -45,
    feedback: [
      [P, 4, 'More mint next time', true],
      [T, 3],
    ],
  },
  {
    id: 'c-o7',
    dishId: 'd-pot-roast',
    offset: -38,
    feedback: [
      [P, 5, 'Best one yet', true],
      [T, 5],
      [H, 4],
    ],
  },
  {
    id: 'c-o8',
    dishId: 'd-mac',
    offset: -22,
    feedback: [
      [P, 3],
      [T, 4],
      [H, 4, '', true],
    ],
  },
  {
    id: 'c-01',
    dishId: 'd-burgers',
    offset: -14,
    feedback: [
      [P, 5],
      [T, 4, 'Bun was a bit dry'],
      [H, 5, '', true],
    ],
  },
  {
    id: 'c-02',
    dishId: 'd-risotto',
    offset: -13,
    feedback: [
      [P, 4, 'Needed more salt', true],
      [T, 5],
      [H, 3, 'A little gluey'],
    ],
  },
  {
    id: 'c-03',
    dishId: 'd-chicken',
    offset: -12,
    feedback: [
      [P, 4],
      [T, 4],
      [H, null, '', true],
    ],
  },
  {
    id: 'c-04',
    dishId: 'd-ravioli',
    offset: -11,
    feedback: [
      [P, 5, '', true],
      [T, 5, 'Best ever'],
      [H, 5],
    ],
  },
  {
    id: 'c-05',
    dishId: 'd-tacos',
    offset: -10,
    feedback: [
      [P, 5, 'Crispy, perfect', true],
      [T, 5],
      [H, 2, 'Too spicy for me'],
    ],
    photos: ['tacos'],
  },
  {
    id: 'c-06',
    dishId: 'd-soup',
    offset: -9,
    feedback: [
      [P, 4, '', true],
      [T, 5, 'More crema next time'],
      [H, 4],
    ],
  },
  // Planned but never made: no feedback, counts for nothing.
  { id: 'c-07', dishId: 'd-shakshuka', offset: -8 },
  {
    id: 'c-08',
    dishId: 'd-galette',
    offset: -7,
    feedback: [
      [P, 5, 'Crust came out flaky', true],
      [T, 4],
      [H, 3],
    ],
  },
  {
    id: 'c-09',
    dishId: 'd-burgers',
    offset: -6,
    feedback: [
      [P, 5],
      [T, 5],
      [H, 4, '', true],
    ],
    photos: ['burger'],
  },
  {
    id: 'c-10',
    dishId: 'd-makhani',
    offset: -5,
    feedback: [
      [P, 4, 'Came out dry. Less time in the oven.', true],
      [T, 3],
      [H, 2],
    ],
    photos: ['makhani'],
  },
  {
    id: 'c-11',
    dishId: 'd-risotto',
    offset: -4,
    feedback: [
      [P, 5, 'Used homemade stock. Much better.', true],
      [T, 5],
      [H, 4],
    ],
    photos: ['risotto'],
  },
  {
    id: 'c-12',
    dishId: 'd-chicken',
    offset: -3,
    feedback: [
      [P, 4],
      [T, 5],
      [H, 4, '', true],
    ],
  },
  { id: 'c-13', dishId: 'd-ravioli', offset: -3, feedback: [[T, 5]] },
  {
    id: 'c-14',
    dishId: 'd-gnocchi',
    offset: -1,
    feedback: [
      [P, 3, 'Gnocchi went soft', true],
      [T, 4],
    ],
  },
  // Tonight: three dishes, one rating already in.
  { id: 'c-15', dishId: 'd-soup', offset: 0, feedback: [[T, 5]] },
  { id: 'c-16', dishId: 'd-galette', offset: 0 },
  { id: 'c-17', dishId: 'd-cheesecake', offset: 0 },
  // The week ahead.
  { id: 'c-18', dishId: 'd-burgers', offset: 1 },
  { id: 'c-19', dishId: 'd-ravioli', offset: 3 },
  { id: 'c-20', dishId: 'd-risotto', offset: 4 },
  { id: 'c-21', dishId: 'd-chicken', offset: 6 },
];

interface NewRecipeSeed {
  id: string;
  source: string;
  url: string;
  /** The feed's title; the preview's name is `name` when it differs. */
  title: string;
  name?: string;
  /** Days relative to today. */
  offset: number;
  /** Minutes after noon (UTC) on that day, so the order within a day is stable. */
  minutes?: number;
  /** In the feed itself (Smitten Kitchen has none: the photo comes from the page). */
  feedImage?: keyof typeof fixtureNewRecipePhotoUrls;
  /** From the page. */
  image?: keyof typeof fixtureNewRecipePhotoUrls;
  /** The page's recipe as text (shared/recipe.ts layout); none for a page without one. */
  recipe?: string;
  hidden?: boolean;
}

const newRecipeSeeds: NewRecipeSeed[] = [
  {
    id: 'n-miso-chicken',
    source: 'bon-appetit',
    url: 'https://www.bonappetit.com/recipe/sticky-miso-chicken',
    title: 'Sticky Miso Chicken',
    offset: -1,
    recipe:
      'Serves 4\n\nIngredients\n- 8 chicken thighs\n- 3 tablespoons white miso\n- 2 tablespoons honey\n- 1 tablespoon rice vinegar\n\nSteps\n1. Whisk the miso, honey and vinegar.\n2. Toss the chicken in it and roast at 425°F until sticky, about 30 minutes.',
  },
  {
    id: 'n-sprouts',
    source: 'bon-appetit',
    url: 'https://www.bonappetit.com/recipe/roasted-brussels-sprouts-with-warm-honey-glaze',
    title: 'Hot Honey Brussels Sprouts',
    offset: -2,
    feedImage: 'sprouts',
    image: 'sprouts',
    recipe:
      'Serves 4\n\nIngredients\n- 1 1/2 pounds Brussels sprouts, halved\n- 3 tablespoons olive oil\n- 2 tablespoons hot honey\n\nSteps\n1. Roast the sprouts in the oil at 450°F until charred, about 20 minutes.\n2. Toss with the hot honey.',
  },
  {
    // A roundup: its page has no recipe data, so it is never shown.
    id: 'n-pies-gallery',
    source: 'bon-appetit',
    url: 'https://www.bonappetit.com/recipe/thanksgiving-pies-roundup',
    title: '31 Thanksgiving Pies Worth a Second Slice',
    offset: -2,
  },
  {
    id: 'n-pecan-pie',
    source: 'bon-appetit',
    url: 'https://www.bonappetit.com/recipe/pecan-cream-pie',
    title: 'Pecan Cream Pie With Brown Sugar Custard',
    offset: -4,
    recipe:
      'Ingredients\n- 1 pie crust\n- 2 cups pecans\n- 3 cups milk\n\nSteps\n1. Blind-bake the crust.\n2. Fill with the custard and pecans and chill.',
    hidden: true,
  },
  {
    id: 'n-anchovy-pasta',
    source: 'bon-appetit',
    url: 'https://www.bonappetit.com/recipe/anchovy-garlic-pasta',
    title: 'Anchovy-Garlic Pasta',
    offset: -5,
    recipe:
      'Serves 2\n\nIngredients\n- 8 ounces spaghetti\n- 6 anchovy fillets\n- 4 garlic cloves, sliced\n- 1/4 cup olive oil\n\nSteps\n1. Cook the pasta.\n2. Melt the anchovies and garlic in the oil, then toss with the pasta.',
  },
  {
    id: 'n-peposo',
    source: 'nyt-cooking',
    url: 'https://cooking.nytimes.com/recipes/794263551-peposo-tuscan-beef-stew',
    title: 'Peposo (Peppery Beef Stew With Red Wine)',
    offset: -3,
    minutes: 30,
    feedImage: 'peposo',
    image: 'peposo',
    recipe:
      'Serves 6 to 8\n\nIngredients\n- 3 pounds beef chuck, in large pieces\n- 1 bottle Chianti\n- 1 head garlic\n- 2 tablespoons black peppercorns, cracked\n\nSteps\n1. Put everything in a heavy pot with a good pinch of salt.\n2. Cover and bake at 300°F until the beef falls apart, about 4 hours.',
  },
  {
    id: 'n-lentil-stew',
    source: 'nyt-cooking',
    url: 'https://cooking.nytimes.com/recipes/794518438-spiced-lentil-stew-with-winter-squash',
    title: 'Spiced Lentil Stew With Winter Squash',
    offset: -3,
    recipe:
      'Serves 4\n\nIngredients\n- 1 cup red lentils\n- 1 small butternut squash, cubed\n- 1 onion, chopped\n- 2 teaspoons garam masala\n\nSteps\n1. Soften the onion with the spice.\n2. Add the squash, lentils and 5 cups water and simmer until soft.',
  },
  {
    // Over 30 days old: no longer current.
    id: 'n-apple-cake',
    source: 'nyt-cooking',
    url: 'https://cooking.nytimes.com/recipes/794575492-apple-cake',
    title: 'Apple Cake',
    offset: -40,
    feedImage: 'appleCake',
    image: 'appleCake',
    recipe:
      'Ingredients\n- 2 cups flour\n- 3 pounds apples\n\nSteps\n1. Layer the batter and apples in a pan and bake.',
  },
  {
    id: 'n-varenyky',
    source: 'smitten-kitchen',
    url: 'https://smittenkitchen.com/2026/10/potato-varenyky/',
    title: 'potato varenyky',
    name: 'Potato varenyky',
    offset: -6,
    image: 'varenyky',
    recipe:
      'Serves 4\n\nIngredients\n- 1 pound potato varenyky\n- 1 onion, sliced\n- 2 tablespoons butter\n- Sour cream, to serve\n\nSteps\n1. Brown the onion in the butter.\n2. Boil the varenyky until they float, then toss them with the onion.\n3. Serve with sour cream.',
  },
  {
    id: 'n-chicken-tacos',
    source: 'smitten-kitchen',
    url: 'https://smittenkitchen.com/2026/09/simple-chicken-tacos/',
    title: 'simple chicken tacos',
    name: 'Simple chicken tacos',
    offset: -20,
    recipe:
      'Serves 4\n\nIngredients\n- 1 1/2 pounds chicken thighs\n- 1 tablespoon chili powder\n- 12 corn tortillas\n- 1 lime\n\nSteps\n1. Rub the chicken with the chili powder and salt.\n2. Grill or broil until charred, then slice.\n3. Serve in warm tortillas with lime.',
  },
  {
    // Already saved: the Black bean soup dish links to it.
    id: 'n-black-bean-soup',
    source: 'smitten-kitchen',
    url: 'https://smittenkitchen.com/2010/01/black-bean-soup-toasted-cumin-seed-crema/',
    title: 'black bean soup + toasted cumin seed crema',
    offset: -10,
    recipe: 'Ingredients\n- 1 pound dried black beans\n\nSteps\n1. Soak the beans overnight.',
  },
];

/**
 * Canned link previews for every fixture link: the dishes' and the new
 * recipes' pages (Discover saves read the page again, design 6.9).
 * The fake's link preview formats them with `shared/recipe.ts`; in end-to-end
 * runs the server reads them from canned pages (`server/testing.ts`).
 */
export const fixtureLinkPreviews: Record<string, CannedPreview> = {
  ...Object.fromEntries(
    newRecipeSeeds.map((n): [string, CannedPreview] => {
      const title = n.name ?? n.title;
      return [
        n.url,
        {
          title,
          imageUrl: n.image ? fixtureNewRecipePhotoUrls[n.image] : null,
          recipe: n.recipe ? { ...recipeFromText(n.recipe), name: title } : null,
        },
      ];
    }),
  ),
  // A dish's own link wins (the saved Black bean soup is the same page).
  ...dishLinkPreviews,
};

/** An evening timestamp on a date, plus a few minutes so ordering is stable. */
/** The id of a starter tag in the fixtures, by its key (shared/tags.ts). */
export const fixtureTagId = (tag: string | { key: string }) =>
  `tag-${typeof tag === 'string' ? tag : tag.key}`;

/** Tags given by hand, by dish: the starter tags the app never gives. */
const handTagSeeds: Record<string, string[]> = {
  'd-mac': ['kids-pick'],
  'd-soup': ['freezes-well', 'make-ahead'],
  'd-salmon': ['dairy-free'],
  'd-cheesecake': ['company-worthy'],
};

function stamp(date: IsoDate, minutes = 0): string {
  return new Date(Date.parse(`${date}T18:00:00.000Z`) + minutes * 60_000).toISOString();
}

export function buildFixtures(
  today: IsoDate,
  options: { timezone?: string; householdName?: string } = {},
): Rows {
  const householdId = FIXTURE_HOUSEHOLD_ID;
  const origin = addDays(today, -120);

  const people: PersonRow[] = [
    { id: P, name: 'Penny', notes: '' },
    { id: T, name: 'Theo', notes: 'Tree nut allergy.' },
    { id: H, name: 'Hana', notes: 'Not a fan of spicy food.' },
  ].map((p, i) => ({ ...p, householdId, createdAt: stamp(origin, i) }));

  const dishes: DishRow[] = dishSeeds.map(({ photo: _photo, added, ...d }, i) => {
    // In the list's order whatever the day: a later seed is the newer dish.
    const created = stamp(added === undefined ? origin : addDays(today, added), 10 + i);
    return {
      ...d,
      householdId,
      createdAt: created,
      updatedAt: created,
      archivedAt: null,
      tagsAssignedAt: created,
    };
  });

  // Tags (design section 5, Tags; section 10): the starter list, every dish
  // given its tags by the app's rules, and a few given by hand.
  const tags = starterTagRows(householdId, fixtureTagId, stamp(origin, 5));
  const dishTags = dishes.flatMap((d) =>
    [...assignTags(d, tags), ...(handTagSeeds[d.id] ?? []).map(fixtureTagId)].map((tagId) => ({
      dishId: d.id,
      tagId,
    })),
  );

  const photos: PhotoRow[] = dishSeeds.flatMap((d) =>
    d.photo
      ? [
          {
            id: `ph-${d.id}`,
            householdId,
            cookId: null,
            dishId: d.id,
            sourceUrl: fixturePhotoUrls[d.photo],
            createdAt: stamp(origin, 30),
          },
        ]
      : [],
  );

  const cooks: CookRow[] = [];
  const feedback: FeedbackRow[] = [];
  cookSeeds.forEach((c, i) => {
    const date = addDays(today, c.offset);
    // Future cooks were planned a few days ago; others on the day.
    const created = c.offset > 0 ? stamp(addDays(today, -2), i) : stamp(date, i - 600);
    // In the order added: each goes last on its day.
    const position = cooks.filter((other) => other.date === date).length;
    cooks.push({ id: c.id, householdId, dishId: c.dishId, date, position, createdAt: created });
    for (const [personId, stars, comment = '', madeIt = false] of c.feedback ?? []) {
      feedback.push({ cookId: c.id, personId, stars, comment, madeIt, updatedAt: stamp(date, 90) });
    }
    (c.photos ?? []).forEach((key, j) => {
      photos.push({
        id: `ph-${c.id}-${j}`,
        householdId,
        cookId: c.id,
        dishId: null,
        sourceUrl: fixturePhotoUrls[key],
        createdAt: stamp(date, 60 + j),
      });
    });
  });

  return {
    household: {
      id: householdId,
      name: options.householdName ?? 'Our household',
      timezone: options.timezone ?? 'America/Los_Angeles',
    },
    people,
    dishes,
    tags,
    dishTags,
    cooks,
    feedback,
    photos,
    feedItems: newRecipeSeeds.map((n): FeedItemRow => {
      const noon = new Date(
        Date.parse(`${addDays(today, n.offset)}T12:00:00.000Z`) + (n.minutes ?? 0) * 60_000,
      ).toISOString();
      const seen = new Date(Date.parse(noon) + 2 * 60 * 60_000).toISOString();

      return {
        id: n.id,
        householdId,
        source: n.source,
        url: n.url,
        feedTitle: n.title,
        feedImageUrl: n.feedImage ? fixtureNewRecipePhotoUrls[n.feedImage] : null,
        publishedAt: noon,
        firstSeenAt: seen,
        checkedAt: seen,
        hasRecipe: n.recipe != null,
        // Only what the card needs; the recipe is on the page (fixtureLinkPreviews).
        preview: {
          title: n.name ?? n.title,
          imageUrl: n.image ? fixtureNewRecipePhotoUrls[n.image] : null,
        },
        hiddenAt: n.hidden ? seen : null,
      };
    }),
    sites: Object.keys(fixtureSiteIconUrls).map((host): SiteRow => ({
      householdId,
      host,
      iconId: `si-${host.replace(/[^a-z0-9]/g, '-')}`,
      checkedAt: stamp(origin, 20),
    })),
    // Nights that are not cooking (design section 10): a past day with only a
    // note, and one coming up.
    dayNotes: [
      { offset: -2, text: 'Leftovers' },
      { offset: 2, text: 'Out: Thai place' },
    ].map(({ offset, text }) => ({
      householdId,
      date: addDays(today, offset),
      text,
      updatedAt: stamp(addDays(today, Math.min(offset, -2))),
    })),
  };
}
