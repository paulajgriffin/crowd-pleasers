/**
 * Dish details (design section 5, Dish details): a dish's course, cuisine,
 * method, diets, total time, hands-on time, author and description.
 *
 * They are kept in the dish's recipe JSON-LD under schema.org's own property
 * names, as a page gave them or as the dish form set them. `storedDetails`
 * reads what is stored; `workedOutDetails` works out a course, cuisine and
 * method from the dish's name and ingredients when nothing is stored (never
 * stored itself, so better word lists reach every dish); `dishDetails` puts the
 * two together for the views. The rest is for the dish form: text to and from
 * values, and writing what was changed back into the recipe.
 */
import { readIngredient, shopSection } from './groceries';
import { decodeEntities } from './html';
import {
  COURSES,
  DIETS,
  RECIPE_DETAIL_KEYS,
  type Course,
  type Diet,
  type DishDetails,
  type JsonValue,
  type Recipe,
  type RecipeDetailKey,
  type WorkedOutDetail,
} from './types';

/** The cuisines and methods the app knows; a dish may also have others, typed or from a page. */
export const CUISINES = [
  'Italian',
  'Mexican',
  'Indian',
  'East Asian',
  'Middle Eastern',
  'French',
] as const;
export const METHODS = [
  'Sheet pan',
  'Slow cooker',
  'Grill',
  'One pot',
  'Pressure cooker',
  'Sous vide',
  'Bread machine',
] as const;

type Words = readonly (readonly [string, RegExp])[];
const w = (words: string) => new RegExp(`\\b(?:${words})\\b`, 'i');

// ---------------------------------------------------------------------------
// Reading what is stored

/** What a recipe stores for each detail. A missing key means nothing is stored for it. */
export interface StoredDetails {
  /** Null: stored as "none", so the app does not work one out. */
  course?: Course | null;
  /** Empty: stored as "none". */
  cuisine?: string[];
  method?: string[];
  diets?: Diet[];
  totalMinutes?: number;
  handsOnMinutes?: number;
  author?: string;
  description?: string;
}

/** The strings in a value that is text, or a list of text, split at commas. */
function listed(value: unknown): string[] {
  const texts = Array.isArray(value) ? value : [value];
  return texts
    .filter((t): t is string => typeof t === 'string')
    .flatMap((t) => t.split(','))
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter((t) => t !== '');
}

/** A property stored as an empty list: how the form stores "none". */
const isNone = (value: unknown) => Array.isArray(value) && value.length === 0;

/** The words pages use for each course, tried in this order on each of a category's words. */
const COURSE_WORDS: readonly (readonly [Course, RegExp])[] = [
  ['Main', w('mains?|main (?:course|dish)(?:es)?|entr[eé]es?|dinners?|supper|lunch')],
  ['Side', w('sides?|side dish(?:es)?')],
  ['Breakfast', w('breakfasts?|brunch')],
  ['Bread', w('breads?')],
  ['Dessert', w('desserts?|sweets?|cakes?|cookies?|pies?|pastry|pastries|baking')],
  ['Snack or starter', w('snacks?|starters?|appeti[sz]ers?|hors d.oeuvres?')],
  ['Sauce or condiment', w('sauces?|condiments?|dressings?|dips?')],
  ['Drink', w('drinks?|beverages?|cocktails?|smoothies?')],
];

function courseNamed(words: string[]): Course | undefined {
  for (const word of words) {
    const exact = COURSES.find((c) => c.toLowerCase() === word.toLowerCase());
    if (exact) return exact;
    const found = COURSE_WORDS.find(([, re]) => re.test(word));
    if (found) return found[0];
  }
  return undefined;
}

/** A list in the app's spelling where a word matches one it knows ("italian" is Italian). */
function spelled(words: string[], known: readonly string[]): string[] {
  const out: string[] = [];
  for (const word of words) {
    const value = known.find((k) => k.toLowerCase() === word.toLowerCase()) ?? word;
    if (!out.some((o) => o.toLowerCase() === value.toLowerCase())) out.push(value);
  }
  return out;
}

const DIET_WORDS: readonly (readonly [Diet, RegExp])[] = [
  ['Vegetarian', /vegetarian/i],
  ['Vegan', /vegan/i],
  ['Gluten-free', /gluten[\s-]*free/i],
];
const DIET_VALUES: Record<Diet, string> = {
  Vegetarian: 'https://schema.org/VegetarianDiet',
  Vegan: 'https://schema.org/VeganDiet',
  'Gluten-free': 'https://schema.org/GlutenFreeDiet',
};

const ISO_DURATION =
  /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i;

/** An ISO 8601 duration ("PT1H30M") in whole minutes; undefined when it is not one, or is nothing. */
function isoMinutes(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;
  const m = ISO_DURATION.exec(value.trim());
  if (!m) return undefined;
  const [days, hours, minutes, seconds] = m.slice(1).map((n) => Number(n ?? 0));
  const total = Math.round(days! * 1440 + hours! * 60 + minutes! + seconds! / 60);
  return total > 0 ? total : undefined;
}

/** Minutes as an ISO 8601 duration: 90 is "PT1H30M". */
export function isoDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `PT${h > 0 ? `${h}H` : ''}${m > 0 || h === 0 ? `${m}M` : ''}`;
}

/** The name of the first author a page gives: text, a Person, or a list of either. */
function authorName(value: unknown): string | undefined {
  for (const one of Array.isArray(value) ? value : [value]) {
    const name =
      typeof one === 'string'
        ? one
        : one && typeof one === 'object' && typeof (one as { name?: unknown }).name === 'string'
          ? (one as { name: string }).name
          : '';
    const trimmed = name.replace(/\s+/g, ' ').trim();
    if (trimmed) return trimmed;
  }
  return undefined;
}

/** A page's description as plain text: no tags, entities read, one run of spaces. */
function plainText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = decodeEntities(value.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  return text || undefined;
}

/**
 * What a recipe stores for each detail, read from the page's or the form's
 * words (design section 5, Reading what a page gave).
 */
export function storedDetails(recipe: Record<string, unknown> | null | undefined): StoredDetails {
  if (!recipe) return {};
  const out: StoredDetails = {};

  // Course: the first course the category names; one that names none is as if absent.
  if (isNone(recipe.recipeCategory)) out.course = null;
  else {
    const course = courseNamed(listed(recipe.recipeCategory));
    if (course) out.course = course;
  }

  if (isNone(recipe.recipeCuisine)) out.cuisine = [];
  else {
    const cuisine = spelled(listed(recipe.recipeCuisine), CUISINES);
    if (cuisine.length > 0) out.cuisine = cuisine;
  }

  if (isNone(recipe.cookingMethod)) out.method = [];
  else {
    const method = spelled(listed(recipe.cookingMethod), METHODS);
    if (method.length > 0) out.method = method;
  }

  // Diets: the three the app shows; a page's others are kept and not shown.
  const dietWords = listed(recipe.suitableForDiet);
  const diets = DIETS.filter((d) =>
    dietWords.some((word) => DIET_WORDS.find(([diet]) => diet === d)![1].test(word)),
  );
  if (diets.length > 0) out.diets = diets;

  // Total time: the page's, or its preparation and cooking times added up.
  const prep = isoMinutes(recipe.prepTime);
  const cook = isoMinutes(recipe.cookTime);
  const total =
    isoMinutes(recipe.totalTime) ?? (cook !== undefined ? (prep ?? 0) + cook : undefined);
  if (total !== undefined) out.totalMinutes = total;
  if (prep !== undefined) out.handsOnMinutes = prep;

  const author = authorName(recipe.author);
  if (author) out.author = author;
  const description = plainText(recipe.description);
  if (description) out.description = description;
  return out;
}

// ---------------------------------------------------------------------------
// Working out a course, cuisine and method (design section 5, Worked out)

/** A meat or a fish in a dish's name. */
const MEAT_OR_FISH = w(
  [
    'chicken|murgh|rotisserie|turkey|duck',
    'beef|hamburgers?|burgers?|meatballs?|meatloaf|steaks?|brisket|pot roast|short ribs?',
    'pork|sausages?|bacon|ham|pancetta|prosciutto|chorizo|carnitas|ribs',
    'lamb|kofta',
    'fish|salmon|tuna|cod|halibut|tilapia|trout|sea bass',
    'shrimp|prawns?|scallops?|crab|mussels?|clams?|lobster',
  ].join('|'),
);
/** Beans, eggs as a dish, or a kind of dinner: with a meat or fish, what makes a name a Main. */
const DINNER = w(
  [
    'beans?|lentils?|dal|chickpeas?|tofu|tempeh|halloumi|paneer',
    'shakshuka|frittata|omelet(?:te)?s?|quiche',
    'soup|stew|chili|chowder|curry|ramen|pho',
    'pasta|spaghetti|lasagna|ravioli|gnocchi|mac and cheese|noodles?|chow mein|pad thai|penne|orzo',
    'risotto|pilaf|paella|biryani|fried rice',
    'sandwich(?:es)?|subs?|melts?|wraps?',
    'tacos?|burritos?|quesadillas?|enchiladas?|fajitas?',
    'pizza|pide|flatbreads?|galette|calzone',
    'casserole|stir[- ]fry|kebabs?|masala|makhani',
  ].join('|'),
);
const SAUCE = w('sauce|crema|gravy|vinaigrette|salsa|pesto|jam|chutney|relish|aioli');
const BREAKFAST = w(
  'oats|oatmeal|porridge|pancakes?|waffles?|granola|hash browns?|french toast|scones?|cinnamon rolls',
);
const DESSERT = w(
  'cake|cheesecake|cupcakes?|cookies?|pie|souffl[eé]|sabl[eé]s|brownies?|blondies?|crumble|crisp|tart|pudding|ice cream|cobbler|fudge',
);
const SAVOURY_PIE = w('pot pie|shepherd.?s pie|cottage pie');
const BREAD = w(
  'bread|cornbread|focaccia|biscuits?|scones?|dinner rolls|muffins?|sourdough|bagels?|buns|loaf|brioche',
);
const SNACK = w('platter|dip|nachos|crackers|popcorn');
const SIDE = w(
  'salad|slaw|coleslaw|fries|gratin|on the cob|baked beans|green beans|mashed|roast(?:ed)?|steamed|blanched|saut[eé]ed|creamed|pickled',
);
/** Beans that are a side, not a dinner of beans. */
const SIDE_BEANS = /\b(?:baked|green|string) beans\b/gi;

const CUISINE_WORDS: Words = [
  [
    'Italian',
    w('risotto|lasagna|ravioli|gnocchi|focaccia|pizza|pasta|spaghetti|pesto|carbonara|bolognese'),
  ],
  ['Mexican', w('tacos?|burritos?|enchiladas?|quesadillas?|salsa|carnitas|fajitas?')],
  ['Indian', w('tikka|masala|makhani|murgh|dal|curry|paneer|biryani|naan')],
  ['East Asian', w('miso|ramen|chow mein|teriyaki|stir[- ]fry|bok choy|kimchi|fried rice')],
  ['Middle Eastern', w('pide|kofta|shakshuka|halloumi|hummus|falafel|shawarma|turkish')],
  ['French', w('souffl[eé]|parisienne|sabl[eé]s|ratatouille|quiche')],
];
const METHOD_WORDS: Words = [
  ['Sheet pan', w('sheet[- ]pan')],
  ['Slow cooker', w('slow[- ]cooker|crock[- ]?pot')],
  ['Grill', w('grilled|grill|barbecued?|bbq')],
  ['One pot', w('one[- ]pot|one[- ]pan|skillet')],
  ['Pressure cooker', w('instant pot|pressure[- ]cooker')],
  ['Sous vide', w('sous vide')],
  ['Bread machine', w('bread machine')],
];

const named = (text: string, words: Words) =>
  words.filter(([, re]) => re.test(text)).map(([t]) => t);

/**
 * A course, cuisines and methods for a dish with none stored, from fixed word
 * lists. Cuisine and method read the name only; course reads the name, then
 * the ingredient list. Wrong sometimes, which is why the form can change them.
 */
export function workedOutDetails(
  name: string,
  ingredients: readonly string[] = [],
): { course: Course | null; cuisine: string[]; method: string[] } {
  // "X with Y": X says what the dish is, so the lasagna's sauce does not make it a sauce.
  const head = name.split(/\s+with\s+|\s+-\s+/i)[0] ?? name;
  const foods = ingredients.map((line) => readIngredient(line)).filter((f) => f !== null);
  const meatBought = foods.some((f) => shopSection(f.food, f.unit) === 'meat');
  const meatNamed = MEAT_OR_FISH.test(name);
  const dinnerNamed = DINNER.test(name.replace(SIDE_BEANS, ''));

  let course: Course | null = null;
  if (SAUCE.test(head.split(' ').slice(-2).join(' '))) course = 'Sauce or condiment';
  else if (BREAKFAST.test(head)) course = 'Breakfast';
  else if (DESSERT.test(head) && !meatNamed && !SAVOURY_PIE.test(head)) course = 'Dessert';
  else if (BREAD.test(head)) course = 'Bread';
  else if (SNACK.test(head)) course = 'Snack or starter';
  else if (SIDE.test(head) && !meatNamed && !DINNER.test(head.replace(SIDE_BEANS, ''))) {
    course = 'Side';
  } else if (meatNamed || dinnerNamed || meatBought) course = 'Main';
  else {
    // Baking, by its ingredients: flour and sugar with butter, eggs or oil.
    const all = foods.map((f) => f.food.toLowerCase()).join(' | ');
    if (/flour/.test(all) && /sugar/.test(all) && /butter|eggs?|oil/.test(all)) course = 'Dessert';
  }

  return { course, cuisine: named(name, CUISINE_WORDS), method: named(name, METHOD_WORDS) };
}

/** A dish's details as shown: what is stored, and what is worked out where nothing is. */
export function dishDetails(dish: { name: string; recipe: Recipe | null }): DishDetails {
  const stored = storedDetails(dish.recipe);
  const guess = workedOutDetails(dish.name, dish.recipe?.recipeIngredient ?? []);
  const workedOut: WorkedOutDetail[] = [];
  if (stored.course === undefined && guess.course) workedOut.push('course');
  if (stored.cuisine === undefined && guess.cuisine.length > 0) workedOut.push('cuisine');
  if (stored.method === undefined && guess.method.length > 0) workedOut.push('method');
  return {
    course: stored.course !== undefined ? stored.course : guess.course,
    cuisine: stored.cuisine ?? guess.cuisine,
    method: stored.method ?? guess.method,
    diets: stored.diets ?? [],
    totalMinutes: stored.totalMinutes ?? null,
    handsOnMinutes: stored.handsOnMinutes ?? null,
    author: stored.author ?? null,
    description: stored.description ?? null,
    workedOut,
  };
}

// ---------------------------------------------------------------------------
// Times as text, for the dish page and the form

/** Minutes as shown: "45 min", "1 hr", "1 hr 30 min". */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h > 0 ? `${h} hr` : '', m > 0 || h === 0 ? `${m} min` : ''].filter(Boolean).join(' ');
}

/**
 * A time typed on the form, in whole minutes: "45", "45 min", "1 hr 30 min",
 * "1h30", "1.5 hours", "1:30". Null when it cannot be read or comes to nothing.
 */
export function parseMinutes(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (t === '') return null;
  const clock = /^(\d+):([0-5]\d)$/.exec(t);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]) || null;
  const m =
    /^(?:(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours))?\s*(?:and\s+)?(?:(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)?)?$/.exec(
      t,
    );
  if (!m || (m[1] === undefined && m[2] === undefined)) return null;
  const total = Math.round(Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0));
  return total > 0 ? total : null;
}

// ---------------------------------------------------------------------------
// Writing details back (the dish form, design 6.6)

/** A recipe's detail properties as stored, in the page's own words. */
export function detailProperties(
  recipe: Record<string, unknown> | null | undefined,
): Partial<Record<RecipeDetailKey, JsonValue>> {
  const out: Partial<Record<RecipeDetailKey, JsonValue>> = {};
  if (!recipe) return out;
  for (const key of RECIPE_DETAIL_KEYS) {
    if (recipe[key] !== undefined) out[key] = recipe[key] as JsonValue;
  }
  return out;
}

/** What the form set for one or more details; a key left out is left as it is stored. */
export interface DetailChanges {
  /** Null stores "none". */
  course?: Course | null;
  /** An empty list stores "none". */
  cuisine?: string[];
  method?: string[];
  diets?: Diet[];
  /** Null clears it. */
  totalMinutes?: number | null;
  handsOnMinutes?: number | null;
  author?: string | null;
  description?: string | null;
}

/** Detail properties with the form's changes written over them. */
export function withDetailChanges(
  properties: Partial<Record<RecipeDetailKey, JsonValue>>,
  changes: DetailChanges,
): Partial<Record<RecipeDetailKey, JsonValue>> {
  const out = { ...properties };
  const put = (key: RecipeDetailKey, value: JsonValue | undefined) => {
    if (value === undefined) delete out[key];
    else out[key] = value;
  };
  if (changes.course !== undefined) put('recipeCategory', changes.course ?? []);
  if (changes.cuisine !== undefined) put('recipeCuisine', spelled(changes.cuisine, CUISINES));
  if (changes.method !== undefined) put('cookingMethod', spelled(changes.method, METHODS));
  if (changes.diets !== undefined) {
    const diets = DIETS.filter((d) => changes.diets!.includes(d)).map((d) => DIET_VALUES[d]);
    put('suitableForDiet', diets.length > 0 ? diets : undefined);
  }
  if (changes.totalMinutes !== undefined) {
    put('totalTime', changes.totalMinutes ? isoDuration(changes.totalMinutes) : undefined);
    // A cleared total takes the page's cooking time with it, or it would be added up again.
    if (!changes.totalMinutes) put('cookTime', undefined);
  }
  if (changes.handsOnMinutes !== undefined) {
    put('prepTime', changes.handsOnMinutes ? isoDuration(changes.handsOnMinutes) : undefined);
  }
  if (changes.author !== undefined) put('author', changes.author?.trim() || undefined);
  if (changes.description !== undefined)
    put('description', changes.description?.trim() || undefined);
  return out;
}

/**
 * A recipe with these detail properties in place of its own. A dish without
 * recipe text can hold details: null with details is a recipe of details
 * alone, and null with none stays null.
 */
export function withDetails(
  recipe: Recipe | null,
  properties: Partial<Record<RecipeDetailKey, JsonValue>>,
): Recipe | null {
  const keys: readonly string[] = RECIPE_DETAIL_KEYS;
  const rest = Object.fromEntries(
    Object.entries(recipe ?? {}).filter(([key]) => !keys.includes(key)),
  );
  const details = detailProperties(properties);
  if (!recipe && Object.keys(details).length === 0) return null;
  return { ...rest, '@context': 'https://schema.org', '@type': 'Recipe', ...details } as Recipe;
}
