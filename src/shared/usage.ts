/**
 * The usage log's contract (design section 5, Usage log). Added 2026-12-07
 * with Paula's OK, to the contract frozen on 2026-11-10.
 *
 * - `USAGE_EVENTS`: every event the log can hold, who records it (the server
 *   for a change, the device for what the page reports), and a strict shape of
 *   what its `detail` may carry. A detail holds numbers, yes or no, ids, dates
 *   and a few fixed words, never typed text: an unknown key or any other text
 *   fails the shape, and the event is not recorded.
 * - `UsageReport`: the input of `POST /api/usage`.
 * - `USAGE_HEADERS`: the four request headers the app's pages send.
 */
import { z } from 'zod';

// ---------------------------------------------------------------------------
// What a detail may hold

/**
 * An id as the log keeps it: a row id, a device id or an action id. Letters,
 * digits, `_` and `-` only, so a field for an id can never carry a sentence.
 */
export const UsageId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
export type UsageId = z.infer<typeof UsageId>;

/** A calendar date, `YYYY-MM-DD`. */
const UsageDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** How many of something: a whole number, never negative. */
const Count = z.number().int().min(0).max(100_000);

/** A multiple of a recipe: the Groceries steps, 0 for Skip. */
const Multiple = z.number().min(0).max(100);

/** Which of the app's two layouts was showing (the 900px switch), not the machine. */
export const UsageLayout = z.enum(['phone', 'desktop']);
export type UsageLayout = z.infer<typeof UsageLayout>;

/**
 * A screen, as its route's pattern (`/`, `/ideas`, `/dishes/:id`), never an
 * address: each part is a lower-case word, a `:name` or `*`, so a part with a
 * digit in it (an id, a date) is refused.
 */
export const UsageScreen = z
  .string()
  .max(80)
  .regex(/^\/$|^(\/([a-z][a-z-]*|:[A-Za-z]+|\*))+$/);
export type UsageScreen = z.infer<typeof UsageScreen>;

/** The build that recorded an event: a git commit, or `dev`. */
export const UsageAppVersion = z.string().regex(/^[A-Za-z0-9._-]{1,40}$/);

/** The three kinds of day note, as its icon reads them (design 6.1; `noteKind` in rules.ts). */
export const NoteKind = z.enum(['leftovers', 'out', 'other']);
export type NoteKind = z.infer<typeof NoteKind>;

/** A link's host, lower-cased: the one piece of text from outside a detail may hold. */
const Host = z
  .string()
  .max(253)
  .regex(/^[a-z0-9.:[\]-]+$/);

/** The controls that put a dish on a day (design section 5, Usage log). */
export const PutControl = z.enum([
  /** Add on a recipe box card, with a day picked. */
  'box_add',
  /** A recipe box card dragged onto a day. */
  'box_drag',
  /** A search result, on the Plan. */
  'search_result',
  /** `Add "…" as a new dish`, on the Plan. */
  'new_dish',
  /** Schedule on an Ideas card; `shelf` says which shelf. */
  'ideas_card',
]);
export type PutControl = z.infer<typeof PutControl>;

/** The Ideas shelves a dish is scheduled from (the contract's IdeaShelfKey). */
const Shelf = z.enum(['most-loved', 'try-something-new', 'bring-it-back', 'heavy-rotation']);

/**
 * The part of a suggested dish's score that gave its reason (the contract's
 * SuggestionPart; design section 5, Suggestions).
 */
const Suggested = z.enum(['never', 'shares', 'rested']);

/** A tag's group (the contract's TagGroup; design section 5, Tags). */
const TagGroupName = z.enum(['main', 'kind', 'effort', 'free', 'occasion', 'ours']);

const nothing = z.strictObject({});

const server = <S extends z.ZodType>(detail: S) => ({ source: 'server' as const, detail });
const device = <S extends z.ZodType>(detail: S) => ({ source: 'device' as const, detail });

// ---------------------------------------------------------------------------
// The events

export const USAGE_EVENTS = {
  // --- Changes, recorded by the server when one succeeds ---------------------
  /** About the dish. */
  dish_created: server(
    z.strictObject({
      hasLink: z.boolean(),
      hasRecipe: z.boolean(),
      /** How many tags it was saved with (design section 5, Tags; since 2026-12-10). */
      tags: Count.optional(),
    }),
  ),
  dish_edited: server(nothing),
  dish_archived: server(nothing),
  dish_restored: server(nothing),
  dish_deleted: server(nothing),
  dish_photo_set: server(nothing),
  dish_photo_removed: server(nothing),
  /** About the cook, its dish and its date. */
  cook_added: server(nothing),
  /** The date is the day it moved to; `fromDate` the day it left. */
  cook_moved: server(z.strictObject({ fromDate: UsageDate })),
  cook_reordered: server(nothing),
  cook_removed: server(nothing),
  /**
   * About the cook, its dish, its date, and whose row it is (the subject).
   * Which of the three changed, and the stars as they now are. Never the comment.
   */
  feedback_set: server(
    z.strictObject({
      starsChanged: z.boolean(),
      commentChanged: z.boolean(),
      madeItChanged: z.boolean(),
      stars: z.number().int().min(1).max(5).nullable(),
    }),
  ),
  /** About the cook. */
  cook_photo_added: server(nothing),
  cook_photo_removed: server(nothing),
  /** About the date. Never the note's words. */
  day_note_set: server(z.strictObject({ kind: NoteKind })),
  day_note_moved: server(z.strictObject({ kind: NoteKind, fromDate: UsageDate })),
  day_note_removed: server(z.strictObject({ kind: NoteKind })),
  /** About the person (the subject). */
  person_added: server(nothing),
  person_edited: server(nothing),
  person_removed: server(nothing),
  /**
   * A tag on the household's list (design section 5, Tags): its group, and
   * whether it began as a starter tag. Removed: how many dishes it came off.
   * Never its name. Added 2026-12-10 with Paula's OK.
   */
  tag_added: server(z.strictObject({ group: TagGroupName, starter: z.boolean() })),
  tag_renamed: server(z.strictObject({ group: TagGroupName, starter: z.boolean() })),
  tag_removed: server(z.strictObject({ group: TagGroupName, starter: z.boolean(), dishes: Count })),
  calendar_link_made: server(nothing),
  /** It changes nothing, but it is how a recipe gets in. */
  link_preview: server(
    z.strictObject({ host: Host, result: z.enum(['recipe', 'name', 'nothing']) }),
  ),
  /**
   * A change the server refused: which was asked for (the method and the
   * route's pattern), what it was about (the ids in its address), and the
   * contract's error code.
   */
  change_refused: server(
    z.strictObject({
      method: z.enum(['POST', 'PUT', 'PATCH', 'DELETE']),
      route: UsageScreen,
      code: z.enum(['not_found', 'invalid', 'conflict', 'rule']),
      /** The photo in the address, for the route that names one. */
      itemId: UsageId.optional(),
    }),
  ),

  // --- What happens on the device, reported by the page ----------------------
  /**
   * A move to another screen. About the dish, cook or date it shows.
   * `withLink`: the dish form opened with a link in its address (the share sheet).
   * `fromPage`: that link came from the browser bookmark (since 2026-12-22).
   * `shelves`: how many cards each Ideas shelf showed. `lines`, `ticked`: the
   * grocery list as it opened. `toRate`: how many dinners Still to rate showed
   * on the Plan (design section 5, Still to rate; since 2026-12-28).
   */
  screen_opened: device(
    z.strictObject({
      withLink: z.boolean().optional(),
      fromPage: z.boolean().optional(),
      shelves: z
        .strictObject({
          'most-loved': Count,
          'try-something-new': Count,
          'bring-it-back': Count,
          'heavy-rotation': Count,
        })
        .optional(),
      lines: Count.optional(),
      ticked: Count.optional(),
      toRate: Count.optional(),
    }),
  ),
  /** The page came back into view after a minute or more out of sight. */
  app_shown: device(nothing),
  /** About the person picked (the subject). */
  person_picked: device(nothing),
  /**
   * On the Plan or the Dishes list (the screen says which): how many dishes were found,
   * and how many of those by an ingredient (design section 5, Search by ingredient; since
   * 2027-01-01, a page loaded before then does not send it). Never the words.
   */
  dishes_searched: device(z.strictObject({ found: Count, byIngredient: Count.optional() })),
  /**
   * The Dishes list filtered (design 6.4): how many courses, cuisines, methods and tags are
   * switched on, and how many dishes were found. Never which. Added 2026-12-10.
   */
  dishes_filtered: device(
    z.strictObject({
      courses: Count,
      // Since 2026-12-15; a page loaded before then sends neither.
      cuisines: Count.optional(),
      methods: Count.optional(),
      tags: Count,
      // Counted apart until 2026-12-22, when diets became tags; an older page still sends it.
      diets: Count.optional(),
      found: Count,
    }),
  ),
  /**
   * A dinner pressed in Still to rate, on the Plan: about its day (design
   * section 5, Still to rate). Added 2026-12-28 with Paula's OK.
   */
  still_to_rate_pressed: device(nothing),
  /** Cook pressed on the Plan: how many recipes the day has, and how many tabs opened. */
  cook_pressed: device(z.strictObject({ recipes: Count, opened: Count })),
  /**
   * About the dish and the day. Shares its action id with the server's `cook_added`.
   * `suggested`: the recipe box card was a suggested dish, and which part gave
   * its reason (added 2026-12-07 with Paula's OK).
   */
  dish_put_on_day: device(
    z.strictObject({
      control: PutControl,
      shelf: Shelf.optional(),
      suggested: Suggested.optional(),
    }),
  ),
  groceries_days_changed: device(nothing),
  /** About the cook and its dish. */
  groceries_multiplier_changed: device(z.strictObject({ multiplier: Multiple })),
  /** How many lines the list has and how many are now ticked. Never which. */
  groceries_line_ticked: device(z.strictObject({ on: z.boolean(), lines: Count, ticked: Count })),
  groceries_item_added: device(nothing),
  groceries_line_moved: device(nothing),
  groceries_ticks_cleared: device(nothing),
  /** About the dish. */
  keep_screen_on_switched: device(z.strictObject({ on: z.boolean() })),
  /** About the dish, and its cook when the page was opened from one. */
  dish_multiple_changed: device(z.strictObject({ multiple: Multiple })),
  recipe_link_opened: device(nothing),
  /** Household, "On this device". */
  setting_switched: device(
    z.strictObject({ setting: z.enum(['holidays', 'food_days']), on: z.boolean() }),
  ),
} as const;

export type UsageEventName = keyof typeof USAGE_EVENTS;
export type UsageSource = (typeof USAGE_EVENTS)[UsageEventName]['source'];

type NamesFrom<S extends UsageSource> = {
  [N in UsageEventName]: (typeof USAGE_EVENTS)[N]['source'] extends S ? N : never;
}[UsageEventName];

/** The events the server records. */
export type ServerEventName = NamesFrom<'server'>;
/** The events the page reports. */
export type DeviceEventName = NamesFrom<'device'>;

/** What an event's `detail` holds. */
export type UsageDetail<N extends UsageEventName> = z.input<(typeof USAGE_EVENTS)[N]['detail']>;

export const usageEventNames = Object.keys(USAGE_EVENTS) as UsageEventName[];

export function isUsageEventName(name: unknown): name is UsageEventName {
  return typeof name === 'string' && Object.hasOwn(USAGE_EVENTS, name);
}

/** Check a detail against its event's shape: the parsed detail, or null when it fails. */
export function parseUsageDetail(name: UsageEventName, detail: unknown): object | null {
  const result = USAGE_EVENTS[name].detail.safeParse(detail ?? {});
  return result.success ? (result.data as object) : null;
}

// ---------------------------------------------------------------------------
// What an event is about

/** The dish, cook, day on the Plan and person an event is about, where it is about one. */
export const UsageAbout = z.strictObject({
  dishId: UsageId.nullish(),
  cookId: UsageId.nullish(),
  /** A day on the Plan, in the household's calendar like every plan date. */
  planDate: UsageDate.nullish(),
  /** Whose row a rating is, the person added or edited, the person picked. */
  subjectPersonId: UsageId.nullish(),
});
export type UsageAbout = z.infer<typeof UsageAbout>;

// ---------------------------------------------------------------------------
// POST /api/usage

/** The most events one report may carry. */
export const USAGE_REPORT_MAX = 50;

/** An event is never dated more than a day before its report arrived. */
export const USAGE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const deviceEventNames = usageEventNames.filter(
  (n) => USAGE_EVENTS[n].source === 'device',
) as DeviceEventName[];

/** One event of a report. Its detail is checked against its event's shape separately. */
export const ReportedEvent = z.strictObject({
  name: z.enum(deviceEventNames as [DeviceEventName, ...DeviceEventName[]]),
  /** How long before the report was sent it happened, in milliseconds. */
  agoMs: z.number().refine(Number.isFinite),
  about: UsageAbout.optional(),
  detail: z.record(z.string(), z.unknown()).optional(),
  /** Shared with the request that made the change this led to, if any. */
  actionId: UsageId.optional(),
});
export type ReportedEvent = z.input<typeof ReportedEvent>;

/**
 * POST /api/usage — what happened on the device, a few events at a time.
 * Each event is checked on its own, so one that fails is dropped and the rest
 * are kept; that is why `events` is not typed more closely here.
 */
export const UsageReport = z.object({
  /** The page's build. */
  appVersion: UsageAppVersion,
  events: z.array(z.unknown()).max(USAGE_REPORT_MAX),
});
export type UsageReport = { appVersion: string; events: ReportedEvent[] };

// ---------------------------------------------------------------------------
// Request headers

/**
 * What every request from the app's pages says about where it came from. A
 * request without them (the tests, a script, the container's health check) is
 * recorded with none, and is never given a device cookie.
 */
export const USAGE_HEADERS = {
  /** The person picked in "who are you?" on that device; absent before a choice. */
  person: 'X-Usage-Person',
  /** `phone` or `desktop`: the layout showing. */
  layout: 'X-Usage-Layout',
  /** The screen the request was made from, as its route's pattern. */
  screen: 'X-Usage-Screen',
  /** The action id of what was pressed, on the request that makes its change. */
  action: 'X-Usage-Action',
} as const;
