/**
 * Tags (design section 5, Tags): words on a dish for what its details cannot
 * say. Six fixed groups, a starter list each household's list begins as, the
 * rules that give a dish its tags once, when it is added, and how search and
 * the Dishes list's filter find dishes by tags and details.
 *
 * The fake Api and the server both use these, so they cannot disagree.
 */
import { dishDetails, storedDetails } from './details';
import { answersFor, dietKeys } from './diets';
import { readIngredient, shopSection } from './groceries';
import {
  TAG_GROUPS,
  type Course,
  type DishTag,
  type Recipe,
  type TagGroup,
  type TagRow,
} from './types';

// ---------------------------------------------------------------------------
// Groups and the starter list

export const TAG_GROUP_LABELS: Record<TagGroup, string> = {
  main: 'Main ingredient',
  kind: 'Kind of dish',
  effort: 'Effort',
  // "Free of" until 2026-12-22; the group keeps its stored name, `free`.
  free: 'Diet',
  occasion: 'Occasion',
  ours: 'Ours',
};

export interface StarterTag {
  /** Names the tag for the rules; kept when the household renames it. */
  key: string;
  group: TagGroup;
  name: string;
  /** The app gives it to a dish by itself; the rest are given by hand only. */
  auto: boolean;
}

const starter = (group: TagGroup, auto: boolean, tags: [key: string, name: string][]) =>
  tags.map(([key, name]): StarterTag => ({ key, group, name, auto }));

/** What every household's list starts as, in the order it is shown. */
export const STARTER_TAGS: readonly StarterTag[] = [
  ...starter('main', true, [
    ['chicken', 'Chicken'],
    ['turkey', 'Turkey'],
    ['beef', 'Beef'],
    ['pork', 'Pork'],
    ['lamb', 'Lamb'],
    ['fish', 'Fish and seafood'],
    ['eggs', 'Eggs'],
    ['beans', 'Beans and lentils'],
    ['tofu', 'Tofu'],
    ['vegetables', 'Vegetables'],
  ]),
  ...starter('kind', true, [
    ['soup', 'Soup or stew'],
    ['pasta', 'Pasta and noodles'],
    ['rice', 'Rice and grains'],
    ['salad', 'Salad'],
    ['sandwich', 'Sandwiches and burgers'],
    ['pizza', 'Pizza and flatbread'],
    ['tacos', 'Tacos'],
    ['curry', 'Curry'],
    ['casserole', 'Casserole'],
  ]),
  ...starter('effort', true, [
    ['quick', 'Quick'],
    ['hands-off', 'Hands-off'],
    ['project', 'Project'],
    ['ahead', 'Start the day before'],
  ]),
  // Diet (shared/diets.ts).
  ...starter('free', true, [
    ['vegan', 'Vegan'],
    ['vegetarian', 'Vegetarian'],
    ['pescatarian', 'Pescatarian'],
    ['dairy-free', 'Dairy-free'],
    ['gluten-free', 'Gluten-free'],
  ]),
  ...starter('occasion', true, [
    ['thanksgiving', 'Thanksgiving'],
    ['christmas', 'Christmas'],
    ['party', 'Party'],
  ]),
  ...starter('occasion', false, [['summer', 'Summer']]),
  ...starter('ours', false, [
    ['kids-pick', "Kids' pick"],
    ['company-worthy', 'Company-worthy'],
    ['freezes-well', 'Freezes well'],
    ['make-ahead', 'Make-ahead'],
    ['sick-day', 'Sick-day food'],
  ]),
];

const starterByKey = new Map(STARTER_TAGS.map((t) => [t.key, t]));

/** Does the app give a tag with this key by itself? */
export function isAutoTag(key: string | null): boolean {
  return key !== null && (starterByKey.get(key)?.auto ?? false);
}

/** A tag's name as names are compared: trimmed and lower-cased. */
export function normalizeTagName(name: string): string {
  return name.trim().toLocaleLowerCase();
}

/**
 * The starter tag a new tag is, when it has a starter tag's name in that tag's
 * group: adding it brings the app's giving back (design section 5, Tags).
 */
export function starterKeyFor(group: TagGroup, name: string): string | null {
  const wanted = normalizeTagName(name);
  return (
    STARTER_TAGS.find((t) => t.group === group && normalizeTagName(t.name) === wanted)?.key ?? null
  );
}

/** The starter list as rows for a household. */
export function starterTagRows(
  householdId: string,
  newId: (starter: StarterTag) => string,
  now: string,
): TagRow[] {
  const next = new Map<TagGroup, number>();
  return STARTER_TAGS.map((t) => {
    const position = next.get(t.group) ?? 0;
    next.set(t.group, position + 1);
    return {
      id: newId(t),
      householdId,
      group: t.group,
      name: t.name,
      key: t.key,
      position,
      createdAt: now,
    };
  });
}

type Ordered = Pick<TagRow, 'group' | 'position' | 'name'>;

/** The groups' order, then each group's own. */
export function byTagOrder(a: Ordered, b: Ordered): number {
  return (
    TAG_GROUPS.indexOf(a.group) - TAG_GROUPS.indexOf(b.group) ||
    a.position - b.position ||
    a.name.localeCompare(b.name)
  );
}

/** Where a new tag goes in its group: last. */
export function nextTagPosition(tags: Pick<TagRow, 'group' | 'position'>[], group: TagGroup) {
  return (
    tags.filter((t) => t.group === group).reduce((max, t) => Math.max(max, t.position), -1) + 1
  );
}

export function duplicateTagNameMessage(name: string): string {
  return `There's already a tag called ${name.trim()}.`;
}

// ---------------------------------------------------------------------------
// How the app picks a dish's tags (design section 5, Tags, How the app picks)

type Words = [key: string, re: RegExp][];
const w = (words: string) => new RegExp(`\\b(?:${words})\\b`, 'i');
const keysIn = (text: string, words: Words) =>
  words.filter(([, re]) => re.test(text)).map(([key]) => key);

/** A meat, a fish, eggs, beans or tofu in a dish's name. */
const MAIN_WORDS: Words = [
  ['chicken', w('chicken|murgh|rotisserie')],
  ['turkey', w('turkey')],
  ['beef', w('beef|steaks?|brisket|pot roast|bulgogi')],
  ['pork', w('pork|bacon|ham|pancetta|prosciutto|chorizo|carnitas|ribs')],
  ['lamb', w('lamb|kofta')],
  [
    'fish',
    w(
      [
        'fish|salmon|tuna|cod|halibut|tilapia|trout|sea bass|snapper|sardines?|seafood',
        'shrimp|prawns?|scallops?|crab|mussels?|clams?|lobster|calamari|squid',
      ].join('|'),
    ),
  ],
  ['eggs', w('eggs?|shakshuka|frittata|omelet(?:te)?s?|quiche|huevos')],
  ['beans', w('beans?|lentils?|dal|dhal|chickpeas?|hummus|falafel')],
  ['tofu', w('tofu|tempeh')],
];
/**
 * A shape that is usually one meat: meatballs are beef and sausages pork,
 * unless the name says what else they are made of ("Chicken sausages").
 */
const SHAPE_WORDS: Words = [
  ['beef', w('meatballs?|meatloaf|hamburgers?|cheeseburgers?|burgers?|sliders?|bolognese')],
  ['pork', w('sausages?|bratwurst|kielbasa|hot dogs?')],
];
const MEATLESS = w('veggie|vegetarian|vegan|meatless');
const VEGETABLE = w(
  [
    'vegetables?|veggies?|cauliflower|broccoli|squash|delicata|pumpkin|eggplant|aubergine',
    'mushrooms?|zucchini|courgettes?|cabbage|brussels sprouts|sweet potato(?:es)?|potato(?:es)?',
    'carrots?|kale|spinach|chard|corn|asparagus|greenbeans|peas|leeks?|beets?|tomato(?:es)?',
    'peppers?|cucumbers?|fennel|artichokes?|onions?|greens|parsnips?|turnips?|okra|bok choy',
    'slaw|coleslaw',
  ].join('|'),
);
/** A meat or fish that usually seasons a dish: not what the dish is made of. */
const SEASONING_MEAT = w('bacon|pancetta|prosciutto|guanciale|lardons?|anchov(?:y|ies)|fish sauce');
/** How an ingredient list writes a meat the name words miss. */
const BOUGHT_BEEF = w(
  'ground (?:meat|chuck|round|sirloin)|chuck|sirloin|stew(?:ing)? meat|meatloaf mix|meatballs?',
);
const BOUGHT_PORK = w('sausages?|bratwurst|kielbasa');
const BOUGHT_BEANS = w('beans?|lentils?|chickpeas?');

const KIND_WORDS: Words = [
  ['soup', w('soups?|stews?|chili|ramen|chowder|pho|minestrone|bisque|goulash|gumbo|pozole')],
  [
    'pasta',
    w(
      [
        'pasta|spaghetti|lasagn[ae]|ravioli|gnocchi|mac and cheese|macaroni|noodles?|chow mein',
        'lo mein|pad thai|penne|orzo|linguine|fettuccine|rigatoni|tortellini|carbonara|ziti',
        'udon|soba|bolognese',
      ].join('|'),
    ),
  ],
  [
    'rice',
    w('rice|risotto|barley|quinoa|farro|pilaf|paella|biryani|couscous|polenta|grits|congee|bulgur'),
  ],
  ['salad', w('salads?|slaw|coleslaw')],
  [
    'sandwich',
    w(
      [
        'sandwich(?:es)?|subs?|hamburgers?|cheeseburgers?|burgers?|sliders?|melts?|wraps?',
        'hot dogs?|grilled cheese|panini|banh mi|sloppy joes?',
      ].join('|'),
    ),
  ],
  ['pizza', w('pizzas?|pide|flatbreads?|galette|calzones?')],
  ['tacos', w('tacos?|burritos?|quesadillas?|enchiladas?|fajitas?|tostadas?|nachos')],
  ['curry', w('curry|curries|masala|makhani|korma|vindaloo|dal|dhal|saag')],
  [
    'casserole',
    w('casseroles?|bake|gratin|pot pie|shepherd.?s pie|cottage pie|enchiladas?|strata|moussaka'),
  ],
];
/** In a soup, the noodles or the barley do not make it pasta or grains. */
const NOT_WITH_SOUP = new Set(['pasta', 'rice']);

const OCCASION_WORDS: Words = [
  ['thanksgiving', w('thanksgiving|stuffing|cranberry sauce|roast turkey')],
  ['christmas', w('christmas|gingerbread|eggnog|yule')],
  ['party', w('party|platter|appetizers?|canap[eé]s?')],
];
const OVERNIGHT = w('overnight');

/** Courses whose dishes get no main ingredient and no kind: a rice pudding is not Rice and grains. */
const NOT_A_DINNER: ReadonlySet<Course> = new Set([
  'Dessert',
  'Bread',
  'Drink',
  'Sauce or condiment',
]);
/** Vegetables is for the table's dishes, not pumpkin oats: these courses, or none. */
const VEGETABLE_COURSES: ReadonlySet<Course> = new Set(['Main', 'Side', 'Snack or starter']);

/** Quick: this many minutes or less in total. */
export const QUICK_MAX_MINUTES = 30;
/** Hands-off: at least this long in total, with no more than `HANDS_OFF_MAX_HANDS_ON` hands-on. */
export const HANDS_OFF_MIN_TOTAL = 60;
export const HANDS_OFF_MAX_HANDS_ON = 20;
/** Project: more than this many minutes hands-on. */
export const PROJECT_MIN_HANDS_ON = 60;

/** Names as the word lists read them: green beans are a vegetable, short ribs are beef. */
function readable(name: string): string {
  return name
    .replace(/\b(?:green|string|runner|french) beans?\b/gi, 'greenbeans')
    .replace(/\b(?:vanilla|coffee|cocoa|jelly) beans?\b/gi, '')
    .replace(/\bshort ribs?\b/gi, 'beef');
}

/** "X with Y": X says what the dish is. */
const headOf = (name: string) => name.split(/\s+with\s+|\s+-\s+/i)[0] ?? name;

function mainFromName(name: string, course: Course | null): string[] {
  const whole = readable(name);
  const head = headOf(whole);
  const inHead = keysIn(head, MAIN_WORDS);
  const named = inHead.length > 0 ? inHead : keysIn(whole, MAIN_WORDS);
  const meats = named.filter((key) => key !== 'eggs');
  // Named outright. An egg beside a meat is not what the dish is.
  if (meats.length > 0) return meats;
  const shaped = MEATLESS.test(whole) ? [] : keysIn(whole, SHAPE_WORDS);
  if (shaped.length > 0) return shaped;
  if (named.length > 0) return named;
  // A vegetable has to be what the dish is ("X with Y": X), not what comes with it.
  const forVegetables = course === null || VEGETABLE_COURSES.has(course);
  return forVegetables && (VEGETABLE.test(head) || MEATLESS.test(whole)) ? ['vegetables'] : [];
}

function mainFromIngredients(lines: readonly string[]): string[] {
  const foods = lines.map((line) => readIngredient(line)).filter((f) => f !== null);
  const meats = foods
    .filter((f) => shopSection(f.food, f.unit) === 'meat' && !SEASONING_MEAT.test(f.food))
    .map((f) => f.food)
    .join(' | ');
  const found = new Set(keysIn(meats, MAIN_WORDS).filter((key) => key !== 'eggs'));
  if (BOUGHT_PORK.test(meats)) found.add('pork');
  const all = readable(foods.map((f) => f.food).join(' | '));
  // "Meatloaf mix" is not in the shop's meat section, so these read every food.
  if (BOUGHT_BEEF.test(all)) found.add('beef');
  if (BOUGHT_BEANS.test(all)) found.add('beans');
  if (/\b(?:tofu|tempeh)\b/i.test(all)) found.add('tofu');
  // In the starter list's order.
  return STARTER_TAGS.filter((t) => found.has(t.key)).map((t) => t.key);
}

function kindFromName(name: string): string[] {
  const whole = readable(name);
  const head = keysIn(headOf(whole), KIND_WORDS);
  const found = head.length > 0 ? head : keysIn(whole, KIND_WORDS);
  return found.includes('soup') ? found.filter((key) => !NOT_WITH_SOUP.has(key)) : found;
}

/**
 * The keys of the starter tags the app gives a dish, by fixed word lists over
 * its name, its ingredient list and its times. Wrong sometimes, which is why
 * the form shows them before saving and the household can change them after.
 */
export function assignedTagKeys(dish: { name: string; recipe: Recipe | null }): string[] {
  const { name, recipe } = dish;
  const keys: string[] = [];

  const course = dishDetails(dish).course;
  if (course === null || !NOT_A_DINNER.has(course)) {
    const named = mainFromName(name, course);
    keys.push(
      ...(named.length > 0 ? named : mainFromIngredients(recipe?.recipeIngredient ?? [])),
      ...kindFromName(name),
    );
  }

  const { totalMinutes: total, handsOnMinutes: handsOn } = storedDetails(recipe);
  if (total != null && total <= QUICK_MAX_MINUTES) keys.push('quick');
  if (
    total != null &&
    handsOn != null &&
    total >= HANDS_OFF_MIN_TOTAL &&
    handsOn <= HANDS_OFF_MAX_HANDS_ON
  ) {
    keys.push('hands-off');
  }
  if (handsOn != null && handsOn > PROJECT_MIN_HANDS_ON) keys.push('project');
  if (OVERNIGHT.test(name)) keys.push('ahead');

  // Diets: what the page says and what the ingredient list fits, never the name.
  keys.push(...dietKeys(recipe));

  keys.push(...keysIn(name, OCCASION_WORDS));
  return keys;
}

/**
 * The household's tags the app gives a dish: those of `assignedTagKeys` that
 * are still on its list (a removed tag is no longer given).
 */
export function assignTags(
  dish: { name: string; recipe: Recipe | null },
  tags: readonly Pick<TagRow, 'id' | 'key'>[],
): string[] {
  const keys = new Set(assignedTagKeys(dish));
  return tags.filter((t) => t.key !== null && isAutoTag(t.key) && keys.has(t.key)).map((t) => t.id);
}

// ---------------------------------------------------------------------------
// Finding dishes (design section 5, Tags, Finding dishes)

const lower = (text: string) => text.toLocaleLowerCase();
const wordsOf = (text: string) =>
  lower(text)
    .split(/[^\p{L}\p{N}']+/u)
    .filter(Boolean);

/**
 * What a dish is found by besides its name: its tags, course, cuisines and
 * methods. `alsoFoundBy` are the names of the looser diets its own answer for
 * ("vegetarian" finds a vegan dish).
 */
export function dishLabels(dish: {
  tags: readonly Pick<DishTag, 'name'>[];
  course: Course | null;
  cuisine: readonly string[];
  method: readonly string[];
  alsoFoundBy?: readonly string[];
}): string[] {
  return [
    ...dish.tags.map((t) => t.name),
    ...(dish.course ? [dish.course] : []),
    ...dish.cuisine,
    ...dish.method,
    ...(dish.alsoFoundBy ?? []),
  ];
}

/**
 * How a search finds a dish. By `name` when the name contains the text (or
 * there is no text), as search always has. By `label` when every word typed is
 * in the name or begins a word of one of the dish's labels: "quick chicken",
 * "italian side". Otherwise not at all.
 */
export function foundBy(
  name: string,
  labels: readonly string[],
  q: string,
): 'name' | 'label' | null {
  const needle = lower(q.trim());
  if (needle === '' || lower(name).includes(needle)) return 'name';
  return wordsNotFound(name, labels, q).length === 0 ? 'label' : null;
}

/**
 * The words typed that are neither in the dish's name nor begin a word of one
 * of its labels: what is left for its ingredients to account for (design
 * section 5, Search by ingredient).
 */
export function wordsNotFound(name: string, labels: readonly string[], q: string): string[] {
  const inName = lower(name);
  const labelWords = labels.flatMap(wordsOf);
  return lower(q.trim())
    .split(/\s+/)
    .filter(Boolean)
    .filter((word) => !inName.includes(word) && !labelWords.some((l) => l.startsWith(word)));
}

/**
 * Does the text typed mean this tag or detail? It does when every word typed
 * begins one of its words: "veg" means Vegan and Vegetables, "sheet p" means
 * Sheet pan, "free" means Gluten-free. What the Dishes list offers to pick
 * while its search field is typed in (design 6.4, Filter).
 */
export function meantBy(label: string, q: string): boolean {
  const typed = wordsOf(q);
  if (typed.length === 0) return false;
  const words = wordsOf(label);
  return typed.every((t) => words.some((word) => word.startsWith(t)));
}

export interface DishFilter {
  tags?: readonly string[];
  courses?: readonly Course[];
  cuisines?: readonly string[];
  methods?: readonly string[];
}

/** Does a dish with these tags have this one, or (for a diet) a stricter one that answers for it? */
export function hasOrAnswersFor(
  tagIds: ReadonlySet<string>,
  wanted: string,
  tagOf: (tagId: string) => Pick<TagRow, 'group' | 'key'> | undefined,
): boolean {
  if (tagIds.has(wanted)) return true;
  const want = tagOf(wanted);
  if (!want || want.group !== 'free' || want.key === null) return false;
  for (const id of tagIds) {
    const has = tagOf(id);
    if (has?.group === 'free' && answersFor(has.key, want.key)) return true;
  }
  return false;
}

/**
 * Does a dish pass the filter? Within the courses, the cuisines, the methods
 * and within a group of tags it needs any one; across them it needs all; of
 * the Diet group's tags it needs every one, since they are about who can eat
 * it, a stricter diet answering for a looser one. A cuisine or a method is
 * matched ignoring case. `tagOf` gives a tag's group and starter key; a tag it
 * does not know is ignored.
 */
export function passesFilter(
  dish: {
    tagIds: ReadonlySet<string>;
    course: Course | null;
    cuisine: readonly string[];
    method: readonly string[];
  },
  filter: DishFilter,
  tagOf: (tagId: string) => Pick<TagRow, 'group' | 'key'> | undefined,
): boolean {
  const courses = filter.courses ?? [];
  if (courses.length > 0 && (dish.course === null || !courses.includes(dish.course))) return false;
  const anyOf = (chosen: readonly string[] | undefined, has: readonly string[]) => {
    if (!chosen || chosen.length === 0) return true;
    const words = new Set(has.map(lower));
    return chosen.some((word) => words.has(lower(word.trim())));
  };
  if (!anyOf(filter.cuisines, dish.cuisine) || !anyOf(filter.methods, dish.method)) return false;

  const chosen = new Map<TagGroup, string[]>();
  for (const id of filter.tags ?? []) {
    const group = tagOf(id)?.group;
    if (group) chosen.set(group, [...(chosen.get(group) ?? []), id]);
  }
  for (const [group, ids] of chosen) {
    const has = (id: string) => hasOrAnswersFor(dish.tagIds, id, tagOf);
    if (!(group === 'free' ? ids.every(has) : ids.some(has))) return false;
  }
  return true;
}

/** Is anything switched on? */
export function isFiltering(filter: DishFilter): boolean {
  return (
    (filter.tags?.length ?? 0) +
      (filter.courses?.length ?? 0) +
      (filter.cuisines?.length ?? 0) +
      (filter.methods?.length ?? 0) >
    0
  );
}
