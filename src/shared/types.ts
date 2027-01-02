/**
 * The data contract shared by the screens, the fake Api and the server.
 *
 * Two layers:
 *  - Rows: the stored entities, exactly as design section 5 lists them.
 *  - Views and inputs: what each route in design section 9 returns and accepts.
 *
 * Every shape is a zod schema so the server can validate requests and tests can
 * validate responses. FROZEN since the mockup was approved (2026-11-10):
 * change it only by changing docs/design.md first, with Paula's agreement.
 */
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Primitives

/** A calendar date with no time, `YYYY-MM-DD`. */
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
export type IsoDate = z.infer<typeof IsoDate>;

/** An instant, ISO 8601 with time zone, e.g. `2026-11-10T19:30:00.000Z`. */
export const Timestamp = z.string();
export type Timestamp = z.infer<typeof Timestamp>;

export const Id = z.string().min(1);
export type Id = z.infer<typeof Id>;

export const Stars = z.number().int().min(1).max(5);
export type Stars = z.infer<typeof Stars>;

// ---------------------------------------------------------------------------
// Rows (design section 5)

export const HouseholdRow = z.object({
  id: Id,
  name: z.string(),
  timezone: z.string(),
});
export type HouseholdRow = z.infer<typeof HouseholdRow>;

export const PersonRow = z.object({
  id: Id,
  householdId: Id,
  name: z.string(),
  notes: z.string(),
  createdAt: Timestamp,
});
export type PersonRow = z.infer<typeof PersonRow>;

/**
 * A dish's recipe (design section 5, Recipes): a schema.org Recipe in JSON-LD.
 * The app shows and edits the yield, ingredients and steps, or one block of
 * free text as its instructions, read and edited as text through
 * `shared/recipe.ts`. An imported recipe also keeps the page's other Recipe
 * properties, stored but never shown (`recipeExtras` reads them). Other
 * properties added 2026-11-16 at Paula's request.
 */
const RecipeLine = z.string().trim().min(1);
export const HowToStep = z.object({ '@type': z.literal('HowToStep'), text: RecipeLine });
export type HowToStep = z.infer<typeof HowToStep>;
export const HowToSection = z.object({
  '@type': z.literal('HowToSection'),
  name: RecipeLine,
  itemListElement: z.array(HowToStep).min(1),
});
export type HowToSection = z.infer<typeof HowToSection>;
/** The properties the app itself shows and edits; every other one is kept as given. */
export const RECIPE_SHOWN_KEYS = [
  '@context',
  '@type',
  'recipeYield',
  'recipeIngredient',
  'recipeInstructions',
] as const;
/**
 * The properties that hold a dish's details (design section 5, Dish details):
 * course, cuisine, method, total time, hands-on time, author and description.
 * Kept as a page gives them or as the dish form sets them, and read with
 * `storedDetails` (shared/details.ts). `suitableForDiet` is kept with them as
 * the page gave it, though a diet is a tag and not a detail since 2026-12-22:
 * it is read once, when the dish is added (shared/diets.ts). `cookTime` is with them because
 * a page that gives no total time has its preparation and cooking times added
 * up. Added 2026-12-07 with Paula's OK.
 */
export const RECIPE_DETAIL_KEYS = [
  'recipeCategory',
  'recipeCuisine',
  'cookingMethod',
  'suitableForDiet',
  'totalTime',
  'prepTime',
  'cookTime',
  'author',
  'description',
] as const;
export type RecipeDetailKey = (typeof RECIPE_DETAIL_KEYS)[number];
function hasDetailProperty(recipe: Record<string, unknown>): boolean {
  return RECIPE_DETAIL_KEYS.some((key) => recipe[key] !== undefined);
}
/** The most a recipe's other properties may take, as JSON characters (design section 5). */
export const RECIPE_EXTRAS_MAX = 64 * 1024;
/** Any JSON value: what a recipe's other properties hold. */
export const JsonValue = z.json();
export type JsonValue = z.infer<typeof JsonValue>;
/** A recipe's properties other than the shown ones, as stored. */
export function recipeExtras(recipe: Record<string, unknown>): Record<string, JsonValue> {
  const shown: readonly string[] = RECIPE_SHOWN_KEYS;
  return Object.fromEntries(
    Object.entries(recipe).filter(([key]) => !shown.includes(key)),
  ) as Record<string, JsonValue>;
}
export const Recipe = z
  .object({
    '@context': z.literal('https://schema.org'),
    '@type': z.literal('Recipe'),
    /** The yield line as shown: "Serves 4", "Makes 1 10-inch cheesecake". */
    recipeYield: RecipeLine.optional(),
    recipeIngredient: z.array(RecipeLine).min(1).optional(),
    /** Steps and sections, or one block of free text shown exactly as written. */
    recipeInstructions: z
      .union([RecipeLine, z.array(z.union([HowToStep, HowToSection])).min(1)])
      .optional(),
  })
  /** The page's other Recipe properties, kept as given (design section 5, Recipes). */
  .catchall(JsonValue)
  // Since 2026-12-07 a dish without recipe text may hold details alone.
  .refine((r) => r.recipeIngredient || r.recipeInstructions || hasDetailProperty(r), {
    message: 'A recipe needs ingredients, steps or a detail',
  })
  .refine((r) => JSON.stringify(recipeExtras(r)).length <= RECIPE_EXTRAS_MAX, {
    message: "A recipe's other properties are too large",
  });
export type Recipe = z.infer<typeof Recipe>;

export const DishRow = z.object({
  id: Id,
  householdId: Id,
  name: z.string(),
  linkUrl: z.string().nullable(),
  cookbookTitle: z.string().nullable(),
  cookbookPage: z.string().nullable(),
  recipe: Recipe.nullable(),
  notes: z.string().nullable(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
  /** Set while archived (design section 5, Archived dishes). Added 2026-11-15 with Paula's OK. */
  archivedAt: Timestamp.nullable(),
  /**
   * When the app gave the dish its tags (design section 5, Tags); null for a
   * dish added before there were tags and not yet given them. Added 2026-12-10
   * with Paula's OK.
   */
  tagsAssignedAt: Timestamp.nullable(),
  /**
   * Someone has said the dish is fine without a recipe (design section 5,
   * Dishes that need details). Added 2026-12-28 with Paula's OK.
   */
  noRecipeNeeded: z.boolean(),
});
export type DishRow = z.infer<typeof DishRow>;

/** The six groups a tag can be in (design section 5, Tags), in the order they are shown. */
export const TAG_GROUPS = ['main', 'kind', 'effort', 'free', 'occasion', 'ours'] as const;
export const TagGroup = z.enum(TAG_GROUPS);
export type TagGroup = z.infer<typeof TagGroup>;

/** The longest a tag's name can be. */
export const TAG_NAME_MAX = 30;

/**
 * A tag on the household's list (design section 5, Tags). `key` names the
 * starter tag it began as, and so the rule that gives it to a dish; null for a
 * tag the household made. Added 2026-12-10 with Paula's OK.
 */
export const TagRow = z.object({
  id: Id,
  householdId: Id,
  group: TagGroup,
  name: z.string(),
  key: z.string().nullable(),
  /** Its place within its group; only the order matters. */
  position: z.number().int(),
  createdAt: Timestamp,
});
export type TagRow = z.infer<typeof TagRow>;

/** A dish has a tag. */
export const DishTagRow = z.object({ dishId: Id, tagId: Id });
export type DishTagRow = z.infer<typeof DishTagRow>;

/** One time a dish is on a day. Planned and cooked are the same record. */
export const CookRow = z.object({
  id: Id,
  householdId: Id,
  dishId: Id,
  date: IsoDate,
  /**
   * Place in the day's order, top first (design 6.1, "Order within a day").
   * Only the order matters, not the numbers. Added 2026-11-15 with Paula's OK.
   */
  position: z.number().int(),
  createdAt: Timestamp,
});
export type CookRow = z.infer<typeof CookRow>;

/** One person's feedback on one cook. A row with nothing in it is never stored. */
export const FeedbackRow = z.object({
  cookId: Id,
  personId: Id,
  stars: Stars.nullable(),
  comment: z.string(),
  madeIt: z.boolean(),
  updatedAt: Timestamp,
});
export type FeedbackRow = z.infer<typeof FeedbackRow>;

/** Exactly one of cookId / dishId is set. */
export const PhotoRow = z.object({
  id: Id,
  householdId: Id,
  cookId: Id.nullable(),
  dishId: Id.nullable(),
  sourceUrl: z.string().nullable(),
  createdAt: Timestamp,
});
export type PhotoRow = z.infer<typeof PhotoRow>;

/**
 * A night that is not cooking ("Leftovers", "Out: Thai place"): one line of
 * text on a date, at most one per day. Not a dish and not a cook, so it is
 * never rated or counted (design section 5, "A day note is not a dish").
 */
export const DayNoteRow = z.object({
  householdId: Id,
  date: IsoDate,
  text: z.string(),
  updatedAt: Timestamp,
});
export type DayNoteRow = z.infer<typeof DayNoteRow>;

/**
 * A website the household's dish links point to, with its icon (design
 * section 5, Site icons): one row per site, not per dish. `host` is
 * `siteKey(link)`. `iconId` names the stored icon, or is null when none was
 * found. Added 2026-11-15 with Paula's OK.
 */
export const SiteRow = z.object({
  householdId: Id,
  host: z.string().min(1),
  iconId: Id.nullable(),
  checkedAt: Timestamp,
});
export type SiteRow = z.infer<typeof SiteRow>;

// ---------------------------------------------------------------------------
// Building blocks of views

export const Photo = z.object({
  id: Id,
  url: z.string(),
  thumbUrl: z.string(),
});
export type Photo = z.infer<typeof Photo>;

export const Person = z.object({
  id: Id,
  name: z.string(),
  notes: z.string(),
});
export type Person = z.infer<typeof Person>;

export const PersonRef = z.object({ id: Id, name: z.string() });
export type PersonRef = z.infer<typeof PersonRef>;

/** Enough of a dish to draw a card or a search result. */
export const DishRef = z.object({
  id: Id,
  name: z.string(),
  /** Dish photo, else latest cook photo, else null (draw the placeholder tile). */
  cover: Photo.nullable(),
  /**
   * URL of the icon of the website the dish links to, or null (no link, or no
   * icon for that site). Design section 5, Site icons. Added 2026-11-15 with Paula's OK.
   */
  siteIcon: z.string().nullable(),
  /**
   * The dish has no recipe text and nobody has said it needs none (design
   * section 5, Dishes that need details). Added 2026-12-28 with Paula's OK.
   */
  needsDetails: z.boolean(),
});
export type DishRef = z.infer<typeof DishRef>;

/** Derived numbers for one cook (design section 5, "Derived values"). */
export const CookStats = z.object({
  /** Mean of stars, one decimal; null with no ratings. */
  average: z.number().nullable(),
  ratingCount: z.number().int(),
  commentCount: z.number().int(),
  photoCount: z.number().int(),
  madeBy: z.array(PersonRef),
  /** True once it has any stars, comment, "I made it" or photo. Only these count. */
  hasActivity: z.boolean(),
});
export type CookStats = z.infer<typeof CookStats>;

/** A cook as drawn on the Plan screen. */
export const CookCard = z.object({
  id: Id,
  date: IsoDate,
  dish: DishRef,
  stats: CookStats,
});
export type CookCard = z.infer<typeof CookCard>;

export const FeedbackEntry = z.object({
  person: PersonRef,
  stars: Stars.nullable(),
  comment: z.string(),
  madeIt: z.boolean(),
});
export type FeedbackEntry = z.infer<typeof FeedbackEntry>;

/** Read-only summary of one cook (design 6.3), also used in dish history (6.5). */
export const CookSummary = CookCard.extend({
  photos: z.array(Photo),
  /** Only people who left something, in household order. */
  feedback: z.array(FeedbackEntry),
});
export type CookSummary = z.infer<typeof CookSummary>;

export const DishStats = z.object({
  /** Mean of every star rating across the dish's cooks, one decimal; null if none. */
  average: z.number().nullable(),
  ratingCount: z.number().int(),
  /** Number of counted cooks: days before today, and today once it has activity. */
  timesCooked: z.number().int(),
  /** Latest date among counted cooks. */
  lastCooked: IsoDate.nullable(),
});
export type DishStats = z.infer<typeof DishStats>;

export const PersonAverage = z.object({
  person: PersonRef,
  average: z.number(),
  count: z.number().int(),
});
export type PersonAverage = z.infer<typeof PersonAverage>;

// ---------------------------------------------------------------------------
// Views (one per route in design section 9)

/** GET /api/bootstrap */
export const Bootstrap = z.object({
  household: HouseholdRow,
  /** Today in the household's time zone. Every device uses this, never its own clock. */
  today: IsoDate,
  people: z.array(Person),
});
export type Bootstrap = z.infer<typeof Bootstrap>;

export const PlanDay = z.object({
  date: IsoDate,
  /** In the day's order (design 6.1): first added at the top unless reordered. */
  cooks: z.array(CookCard),
  /** The day note's text, or null. Added 2026-11-15 with Paula's OK. */
  note: z.string().nullable(),
});
export type PlanDay = z.infer<typeof PlanDay>;

/** GET /api/plan?from=&to= — every date in the range, empty days included. */
export const PlanView = z.object({
  today: IsoDate,
  days: z.array(PlanDay),
});
export type PlanView = z.infer<typeof PlanView>;

/** One dinner a person has not rated: a day and its dishes, in the day's order. */
export const StillToRateDay = z.object({
  date: IsoDate,
  dishes: z.array(DishRef),
});
export type StillToRateDay = z.infer<typeof StillToRateDay>;

/**
 * GET /api/still-to-rate?person= — the dinners of the last seven days that
 * this person has given no stars to, newest first (design section 5, Still to
 * rate). Added 2026-12-28 with Paula's OK.
 */
export const StillToRateView = z.object({
  today: IsoDate,
  days: z.array(StillToRateDay),
});
export type StillToRateView = z.infer<typeof StillToRateView>;

/** Query for GET /api/still-to-rate: whose missing stars. */
export const StillToRateQuery = z.object({ person: Id });
export type StillToRateQuery = z.infer<typeof StillToRateQuery>;

export const DaySheetCook = z.object({
  id: Id,
  dish: DishRef,
  /** Existing feedback rows only. People without a row have not left anything. */
  feedback: z.array(
    z.object({
      personId: Id,
      stars: Stars.nullable(),
      comment: z.string(),
      madeIt: z.boolean(),
    }),
  ),
  photos: z.array(Photo),
});
export type DaySheetCook = z.infer<typeof DaySheetCook>;

/** GET /api/days/:date — everything the day rating sheet (6.2) needs. */
export const DaySheet = z.object({
  date: IsoDate,
  today: IsoDate,
  /** Every household member; each gets a row in every section. */
  people: z.array(Person),
  cooks: z.array(DaySheetCook),
});
export type DaySheet = z.infer<typeof DaySheet>;

/** The courses a dish can be (design section 5, Dish details). */
export const COURSES = [
  'Main',
  'Side',
  'Breakfast',
  'Bread',
  'Dessert',
  'Snack or starter',
  'Sauce or condiment',
  'Drink',
] as const;
export const Course = z.enum(COURSES);
export type Course = z.infer<typeof Course>;

/** The most tags, courses, cuisines or methods one list can be filtered by. */
export const DISH_FILTER_MAX = 100;
/** A cuisine or a method to filter by: one of the app's, or a household's own word. */
export const DISH_FILTER_WORD_MAX = 60;
const FilterWord = z.string().trim().min(1).max(DISH_FILTER_WORD_MAX);

/**
 * An ingredient a search found a dish by (design section 5, Search by
 * ingredient): the line as the recipe writes it, up to the end of its food.
 * `before` is what comes before the food ("2 ribs "), `food` the food as
 * written ("celery"). Added 2027-01-01.
 */
export const FoundIngredient = z.object({ before: z.string(), food: z.string() });
export type FoundIngredient = z.infer<typeof FoundIngredient>;

/** One row of GET /api/dishes. */
export const DishListItem = z.object({
  id: Id,
  name: z.string(),
  cover: Photo.nullable(),
  /**
   * URL of the icon of the website the dish links to, or null (no link, or no
   * icon for that site). Design section 5, Site icons. Added 2026-11-15 with Paula's OK.
   */
  siteIcon: z.string().nullable(),
  stats: DishStats,
  /** Added 2026-11-15 with Paula's OK (design section 5, Archived dishes). */
  archived: z.boolean(),
  /** As on DishRef (design section 5, Dishes that need details). Added 2026-12-28 with Paula's OK. */
  needsDetails: z.boolean(),
  /**
   * The ingredients the search found this dish by, in the recipe's order: one
   * for the words typed that neither its name nor a tag or detail accounts
   * for. Empty when there is no search, and for a dish found by its name, tags
   * or details (design section 5, Search by ingredient). Added 2027-01-01.
   */
  foundIn: z.array(FoundIngredient),
});
export type DishListItem = z.infer<typeof DishListItem>;

/** `recent`: most recently cooked first. `added`: newest dish first. */
export const DishSort = z.enum(['relevance', 'name', 'average', 'recent', 'added']);
export type DishSort = z.infer<typeof DishSort>;

/** Query for GET /api/dishes. `relevance` is the default when `q` is set, `name` otherwise. */
/**
 * Which archived dishes a list includes: `hide` (the default) leaves them out,
 * `only` lists only them (the Dishes list's Archived view), `last` puts them
 * after all the others (planning search). Added 2026-11-15 with Paula's OK.
 */
export const DishArchivedFilter = z.enum(['hide', 'only', 'last']);
export type DishArchivedFilter = z.infer<typeof DishArchivedFilter>;

export const DishQuery = z.object({
  q: z.string().optional(),
  sort: DishSort.optional(),
  archived: DishArchivedFilter.optional(),
  /**
   * The filter (design section 5, Tags, Finding dishes): tag ids, courses,
   * cuisines and methods. Within the courses, the cuisines, the methods and
   * within a group of tags a dish needs any one; across them it needs all; of
   * the Diet group's tags it needs every one, a stricter diet answering for a
   * looser one. An id that is not on the household's list is ignored; a
   * cuisine or a method is matched ignoring case. Added 2026-12-10; cuisines
   * and methods 2026-12-15; diets are tags, not a list of their own, since
   * 2026-12-22.
   */
  tags: z.array(Id).max(DISH_FILTER_MAX).optional(),
  courses: z.array(Course).max(DISH_FILTER_MAX).optional(),
  cuisines: z.array(FilterWord).max(DISH_FILTER_MAX).optional(),
  methods: z.array(FilterWord).max(DISH_FILTER_MAX).optional(),
  /**
   * `details`: only the dishes that need details (design section 5, Dishes
   * that need details). Added 2026-12-28 with Paula's OK.
   */
  needs: z.literal('details').optional(),
});
export type DishQuery = z.infer<typeof DishQuery>;

/** The Ideas shelves (design 6.9), in the order the page shows them. */
export const IdeaShelfKey = z.enum([
  'most-loved',
  'try-something-new',
  'bring-it-back',
  'heavy-rotation',
]);
export type IdeaShelfKey = z.infer<typeof IdeaShelfKey>;

export const IdeaShelf = z.object({
  key: IdeaShelfKey,
  /** At most 12, in the shelf's order. Empty shelves are included; the page hides them. */
  dishes: z.array(DishListItem),
});
export type IdeaShelf = z.infer<typeof IdeaShelf>;

/** GET /api/ideas. Added 2026-11-15 with Paula's OK. */
export const IdeasView = z.object({
  today: IsoDate,
  shelves: z.array(IdeaShelf),
});
export type IdeasView = z.infer<typeof IdeasView>;

/** The three parts of a suggested dish's score (design section 5, Suggestions). */
export const SuggestionPart = z.enum(['never', 'shares', 'rested']);
export type SuggestionPart = z.infer<typeof SuggestionPart>;

/**
 * Why a dish is suggested: the part of its score that gave the most points,
 * with the facts its line is written from (`suggestionLine`, shared/suggestions.ts).
 * Facts, not words, so the wording can change without the contract changing.
 */
export const SuggestionReason = z.discriminatedUnion('part', [
  /** Added lately and never on a past day. */
  z.object({
    part: z.literal('never'),
    /** The day the dish was added, in the household's calendar. */
    addedOn: IsoDate,
  }),
  /** Shares a fresh food with a dish planned on today or one of the next 13 days. */
  z.object({
    part: z.literal('shares'),
    /** One or two shared foods as the dish's recipe writes them, the one fewest dishes use first. */
    foods: z.array(z.string().min(1)).min(1).max(2),
    /** The day of the planned dish that shares the first of them. */
    date: IsoDate,
  }),
  /** Liked, and not had for a while. Its average is in the dish's stats. */
  z.object({
    part: z.literal('rested'),
    /** The latest day before today that the dish was on the Plan, rated or not. */
    lastHad: IsoDate,
  }),
]);
export type SuggestionReason = z.infer<typeof SuggestionReason>;

/** A suggested dish: the dish as the Dishes list gives it, and its reason. Never its score. */
export const SuggestedDish = DishListItem.extend({ reason: SuggestionReason });
export type SuggestedDish = z.infer<typeof SuggestedDish>;

/** The most dishes suggested at once (design section 5, Suggestions). */
export const SUGGESTIONS_MAX = 12;

/**
 * GET /api/suggestions: the dishes most likely to be cooked next, most likely
 * first, for the desktop Plan's recipe box (design section 5, Suggestions; 6.1).
 * Worked out from the rows whenever it is asked for. Added 2026-12-07 with
 * Paula's OK.
 */
export const SuggestionsView = z.object({
  today: IsoDate,
  dishes: z.array(SuggestedDish).max(SUGGESTIONS_MAX),
});
export type SuggestionsView = z.infer<typeof SuggestionsView>;

/** One dish on a day of the grocery list (design 6.11): what the list is built from. */
export const GroceryDish = z.object({
  cookId: Id,
  dish: DishRef,
  /** The recipe's yield line ("Serves 4"), or null. */
  recipeYield: z.string().nullable(),
  /** The recipe's ingredient lines as stored; empty when it has none. */
  ingredients: z.array(z.string()),
  cookbookTitle: z.string().nullable(),
  cookbookPage: z.string().nullable(),
  linkUrl: z.string().nullable(),
});
export type GroceryDish = z.infer<typeof GroceryDish>;

export const GroceryDay = z.object({
  date: IsoDate,
  /** The day note's text, or null. */
  note: z.string().nullable(),
  /** In the day's order (design 6.1). */
  dishes: z.array(GroceryDish),
});
export type GroceryDay = z.infer<typeof GroceryDay>;

/**
 * GET /api/groceries: the next 14 days, today first (design 6.11). The client
 * builds the list with `groceryList` (shared/groceries.ts), since the days,
 * multipliers and ticks are kept on the device. Added 2026-11-23 with Paula's OK.
 */
export const GroceriesView = z.object({
  today: IsoDate,
  days: z.array(GroceryDay),
});
export type GroceriesView = z.infer<typeof GroceriesView>;

/**
 * GET and POST /api/calendar: where the calendar feed is (design section 5,
 * Calendar feed). Added 2026-11-30 with Paula's OK.
 */
export const CalendarLink = z.object({
  /** `/calendar/<token>.ics` on the app's own address; null before a link has been made. */
  path: z.string().nullable(),
});
export type CalendarLink = z.infer<typeof CalendarLink>;

/** The details the app works out when a dish has none stored. */
export const WorkedOutDetail = z.enum(['course', 'cuisine', 'method']);
export type WorkedOutDetail = z.infer<typeof WorkedOutDetail>;

/**
 * A dish's details as shown (design section 5, Dish details): what its recipe
 * stores, and for course, cuisine and method what the app works out from the
 * name and ingredients when nothing is stored. Added 2026-12-07 with Paula's OK.
 */
export const DishDetails = z.object({
  course: Course.nullable(),
  cuisine: z.array(z.string()),
  method: z.array(z.string()),
  /** From starting to the table. */
  totalMinutes: z.number().int().positive().nullable(),
  handsOnMinutes: z.number().int().positive().nullable(),
  author: z.string().nullable(),
  description: z.string().nullable(),
  /** Which of the values above were worked out, not stored. */
  workedOut: z.array(WorkedOutDetail),
});
export type DishDetails = z.infer<typeof DishDetails>;

/** A tag as a dish shows it (design section 5, Tags). */
export const DishTag = z.object({ id: Id, group: TagGroup, name: z.string() });
export type DishTag = z.infer<typeof DishTag>;

/** A tag on the household's list, as GET /api/tags gives it. */
export const Tag = DishTag.extend({
  /** The starter tag it began as (shared/tags.ts), whatever it is called now; null for the household's own. */
  key: z.string().nullable(),
  /** The app gives it to a dish by itself when the dish is added. */
  auto: z.boolean(),
  /** How many unarchived dishes have it. */
  dishCount: z.number().int(),
  /**
   * How many unarchived dishes the filter finds with it: for a diet, the
   * dishes with a stricter diet too (a vegan dish is found by Vegetarian).
   * Added 2026-12-22.
   */
  foundCount: z.number().int(),
});
export type Tag = z.infer<typeof Tag>;

/** GET /api/tags: the household's list, every group in order, empty ones included. */
export const TagList = z.array(z.object({ group: TagGroup, tags: z.array(Tag) }));
export type TagList = z.infer<typeof TagList>;

export const Dish = z.object({
  id: Id,
  name: z.string(),
  linkUrl: z.string().nullable(),
  cookbookTitle: z.string().nullable(),
  cookbookPage: z.string().nullable(),
  /** May hold details alone: `hasRecipeText` says whether there is a recipe to read. */
  recipe: Recipe.nullable(),
  /** Added 2026-12-07 with Paula's OK (design section 5, Dish details). */
  details: DishDetails,
  /** In the groups' order, then the list's (design section 5, Tags). Added 2026-12-10 with Paula's OK. */
  tags: z.array(DishTag),
  notes: z.string().nullable(),
  /** The dish's own photo, not the derived cover. */
  photo: Photo.nullable(),
  /**
   * URL of the icon of the website the dish links to, or null (no link, or no
   * icon for that site). Design section 5, Site icons. Added 2026-11-15 with Paula's OK.
   */
  siteIcon: z.string().nullable(),
  /**
   * The form's "No recipe needed" switch, and whether the dish needs details:
   * no recipe text, the switch off, and not archived (design section 5,
   * Dishes that need details). Added 2026-12-28 with Paula's OK.
   */
  noRecipeNeeded: z.boolean(),
  needsDetails: z.boolean(),
});
export type Dish = z.infer<typeof Dish>;

/** GET /api/dishes/:id — the dish page (6.5). */
export const DishDetail = Dish.extend({
  cover: Photo.nullable(),
  stats: DishStats,
  perPerson: z.array(PersonAverage),
  /** Counted cooks only, newest first. */
  history: z.array(CookSummary),
  /** False once the dish has been cooked (design section 7). */
  canDelete: z.boolean(),
  /** Added 2026-11-15 with Paula's OK (design section 5, Archived dishes). */
  archived: z.boolean(),
});
export type DishDetail = z.infer<typeof DishDetail>;

/** POST /api/link-preview */
export const LinkPreview = z.object({
  title: z.string().nullable(),
  imageUrl: z.string().nullable(),
  /**
   * The page's recipe (design 6.6), from its schema.org Recipe data, in the
   * stored shape; null when the page has none. Added 2026-11-10 with Paula's OK.
   */
  recipe: Recipe.nullable(),
});
export type LinkPreview = z.infer<typeof LinkPreview>;

// ---------------------------------------------------------------------------
// Inputs

const optionalText = z
  .string()
  .nullable()
  .optional()
  .transform((v) => (v == null || v.trim() === '' ? null : v));

/** POST /api/dishes */
export const DishCreate = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  linkUrl: optionalText,
  cookbookTitle: optionalText,
  cookbookPage: optionalText,
  /** Null (or omitted on create) for no recipe. */
  recipe: Recipe.nullable().optional(),
  notes: optionalText,
  /** A link-preview image to download and store as the dish photo. */
  photoFromUrl: z.string().url().nullable().optional(),
  /**
   * The dish's tags (design section 5, Tags). Left out when a dish is added,
   * the app gives it its tags; sent, they are stored as they are. On an edit
   * they replace the dish's tags. An id not on the household's list is ignored.
   * Added 2026-12-10 with Paula's OK.
   */
  tagIds: z.array(Id).max(200).optional(),
  /**
   * The dish is fine without a recipe (design section 5, Dishes that need
   * details). Left out, a new dish has it off and an edit leaves it as it was.
   * Added 2026-12-28 with Paula's OK.
   */
  noRecipeNeeded: z.boolean().optional(),
});
export type DishCreate = z.input<typeof DishCreate>;

/** PATCH /api/dishes/:id — any subset. */
export const DishUpdate = DishCreate.partial();
export type DishUpdate = z.input<typeof DishUpdate>;

/** POST /api/cooks — put a dish on a day. */
export const CookCreate = z.object({ dishId: Id, date: IsoDate });
export type CookCreate = z.infer<typeof CookCreate>;

/**
 * PATCH /api/cooks/:id — move to a day, and to a place in its order. `index`
 * is where the cook ends up among that day's dishes, 0 for the top. Omitted,
 * it puts the cook last on a new day and leaves it in place on its own day.
 * The same date with an index reorders the day. Added 2026-11-15 with Paula's OK.
 */
export const CookMove = z.object({ date: IsoDate, index: z.number().int().min(0).optional() });
export type CookMove = z.infer<typeof CookMove>;

/** PUT /api/cooks/:id/feedback/:personId — any subset; omitted fields are kept. */
export const FeedbackPatch = z.object({
  stars: Stars.nullable().optional(),
  comment: z.string().optional(),
  madeIt: z.boolean().optional(),
});
export type FeedbackPatch = z.infer<typeof FeedbackPatch>;

/** The longest day note (design section 5). */
export const DAY_NOTE_MAX = 80;

/** PUT /api/days/:date/note — trimmed; empty text removes the note. */
export const DayNoteSet = z.object({
  text: z
    .string()
    .trim()
    .max(DAY_NOTE_MAX, `Keep the note to ${DAY_NOTE_MAX} characters or fewer.`),
});
export type DayNoteSet = z.input<typeof DayNoteSet>;

/** PATCH /api/days/:date/note — move the note to another day. */
export const DayNoteMove = z.object({ date: IsoDate });
export type DayNoteMove = z.infer<typeof DayNoteMove>;

/** The stored note, as PUT and PATCH /api/days/:date/note return it. */
export const DayNote = z.object({ date: IsoDate, text: z.string() });
export type DayNote = z.infer<typeof DayNote>;

/** POST /api/people */
export const PersonCreate = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  notes: z.string().optional(),
});
export type PersonCreate = z.input<typeof PersonCreate>;

/** PATCH /api/people/:id */
export const PersonUpdate = PersonCreate.partial();
export type PersonUpdate = z.input<typeof PersonUpdate>;

const TagName = z
  .string()
  .trim()
  .min(1, 'Give the tag a name.')
  .max(TAG_NAME_MAX, `Keep a tag's name to ${TAG_NAME_MAX} characters or fewer.`);

/** POST /api/tags */
export const TagCreate = z.object({ group: TagGroup, name: TagName });
export type TagCreate = z.input<typeof TagCreate>;

/** PATCH /api/tags/:id — rename. */
export const TagUpdate = z.object({ name: TagName });
export type TagUpdate = z.input<typeof TagUpdate>;

/**
 * GET /api/dishes/linked?link= — the dish that has this page's link, or null
 * (design 6.6, From the browser bookmark). Added 2026-12-22.
 */
export const LinkedDishQuery = z.object({ link: z.string() });
export type LinkedDishQuery = z.infer<typeof LinkedDishQuery>;
export const LinkedDish = z.object({ dishId: Id.nullable() });
export type LinkedDish = z.infer<typeof LinkedDish>;

/** POST /api/link-preview */
export const LinkPreviewRequest = z.object({ url: z.string().url() });
export type LinkPreviewRequest = z.infer<typeof LinkPreviewRequest>;

// ---------------------------------------------------------------------------
// Errors

export const ErrorCode = z.enum([
  /** No such record. */
  'not_found',
  /** Request body or query failed validation. */
  'invalid',
  /** Clashes with an existing record (duplicate dish name, dish already on that day). */
  'conflict',
  /** Breaks a rule in design section 7 (deleting a cooked dish, rating a future cook). */
  'rule',
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

/** Body of every error response. */
export const ErrorBody = z.object({
  error: z.object({ code: ErrorCode, message: z.string() }),
});
export type ErrorBody = z.infer<typeof ErrorBody>;

export const errorStatus: Record<ErrorCode, number> = {
  not_found: 404,
  invalid: 400,
  conflict: 409,
  rule: 422,
};

// ---------------------------------------------------------------------------
// The usage log (design section 5, Usage log): its events, the input of
// POST /api/usage and the request headers. Added 2026-12-07 with Paula's OK.

export * from './usage';
