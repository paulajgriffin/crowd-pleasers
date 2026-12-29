/**
 * The tables of design section 5, with every constraint the design states.
 * Column names are snake_case; the row types in src/shared/types.ts are the
 * camelCase view of the same data (see db/rows.ts).
 */
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import type { Recipe, TagGroup } from '../../shared/types';

export const household = sqliteTable('household', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  /** IANA time zone; "today" is computed in it. */
  timezone: text('timezone').notNull(),
});

export const person = sqliteTable(
  'person',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => household.id),
    name: text('name').notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('person_household_idx').on(t.householdId)],
);

export const dish = sqliteTable(
  'dish',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => household.id),
    name: text('name').notNull(),
    /**
     * normalizeDishName(name): trimmed and lower-cased in JavaScript (which
     * handles non-ASCII, unlike SQLite's lower()). Always set with `name`.
     */
    nameKey: text('name_key').notNull(),
    linkUrl: text('link_url'),
    cookbookTitle: text('cookbook_title'),
    cookbookPage: text('cookbook_page'),
    /** A schema.org Recipe as JSON-LD (design section 5, Recipes). */
    recipe: text('recipe', { mode: 'json' }).$type<Recipe>(),
    notes: text('notes'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    /** Set while the dish is archived (design section 5, Archived dishes); null otherwise. */
    archivedAt: text('archived_at'),
    /** When the app gave the dish its tags (design section 5, Tags); null until then. */
    tagsAssignedAt: text('tags_assigned_at'),
    /**
     * Someone has said the dish is fine without a recipe (design section 5,
     * Dishes that need details). Off for every dish until a person turns it on.
     */
    noRecipeNeeded: integer('no_recipe_needed', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [uniqueIndex('dish_name_unique').on(t.householdId, t.nameKey)],
);

/**
 * A tag on the household's list (design section 5, Tags). The list starts as
 * the starter list (shared/tags.ts): the migration that made this table gave
 * it to the households there were, and `ensureHousehold` gives it to a new one.
 */
export const tag = sqliteTable(
  'tag',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => household.id),
    /** One of TAG_GROUPS (shared/types.ts). */
    group: text('tag_group').$type<TagGroup>().notNull(),
    name: text('name').notNull(),
    /** normalizeTagName(name). Always set with `name`. */
    nameKey: text('name_key').notNull(),
    /** The starter tag it began as, and so the rule that gives it; null for the household's own. */
    key: text('key'),
    /** Its place within its group. */
    position: integer('position').notNull().default(0),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('tag_name_unique').on(t.householdId, t.nameKey),
    check(
      'tag_group_known',
      sql`${t.group} IN ('main', 'kind', 'effort', 'free', 'occasion', 'ours')`,
    ),
  ],
);

/** A dish has a tag. Rows go with their dish, and with their tag. */
export const dishTag = sqliteTable(
  'dish_tag',
  {
    dishId: text('dish_id')
      .notNull()
      .references(() => dish.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tag.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.dishId, t.tagId] }), index('dish_tag_tag_idx').on(t.tagId)],
);

/** One time a dish is on a day. Planned and cooked are the same record. */
export const cook = sqliteTable(
  'cook',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => household.id),
    dishId: text('dish_id')
      .notNull()
      .references(() => dish.id),
    /** YYYY-MM-DD, no time. */
    date: text('date').notNull(),
    /** Place in the day's order, top first (design 6.1). */
    position: integer('position').notNull().default(0),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('cook_dish_date_unique').on(t.dishId, t.date),
    index('cook_household_date_idx').on(t.householdId, t.date),
  ],
);

/** A row with no stars, an empty comment and made_it false is deleted, not stored. */
export const feedback = sqliteTable(
  'feedback',
  {
    cookId: text('cook_id')
      .notNull()
      .references(() => cook.id),
    personId: text('person_id')
      .notNull()
      .references(() => person.id),
    stars: integer('stars'),
    comment: text('comment').notNull().default(''),
    madeIt: integer('made_it', { mode: 'boolean' }).notNull().default(false),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.cookId, t.personId] }),
    index('feedback_person_idx').on(t.personId),
    check('feedback_stars_range', sql`${t.stars} IS NULL OR ${t.stars} BETWEEN 1 AND 5`),
  ],
);

/** Exactly one of cook_id / dish_id is set; a dish has at most one photo of its own. */
export const photo = sqliteTable(
  'photo',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => household.id),
    cookId: text('cook_id').references(() => cook.id),
    dishId: text('dish_id').references(() => dish.id),
    sourceUrl: text('source_url'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    index('photo_cook_idx').on(t.cookId),
    uniqueIndex('photo_one_per_dish')
      .on(t.dishId)
      .where(sql`${t.dishId} IS NOT NULL`),
    check('photo_one_owner', sql`(${t.cookId} IS NULL) <> (${t.dishId} IS NULL)`),
  ],
);

/** A night that is not cooking: one line of text per day (design section 5). */
export const dayNote = sqliteTable(
  'day_note',
  {
    householdId: text('household_id')
      .notNull()
      .references(() => household.id),
    /** YYYY-MM-DD, no time. */
    date: text('date').notNull(),
    /** Trimmed, 1 to 80 characters; empty text deletes the row instead. */
    text: text('text').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.householdId, t.date] }),
    check('day_note_text_length', sql`length(${t.text}) BETWEEN 1 AND 80`),
  ],
);

/**
 * A website the household's dish links point to, and its icon (design
 * section 5, Site icons): one row per site, not per dish. The icon is
 * `<icon_id>.png` in the photo directory; null when none was found.
 */
export const site = sqliteTable(
  'site',
  {
    householdId: text('household_id')
      .notNull()
      .references(() => household.id),
    /** siteKey(link): lower-cased host without a leading "www.". */
    host: text('host').notNull(),
    iconId: text('icon_id'),
    /** When the icon was last looked for. */
    checkedAt: text('checked_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.householdId, t.host] })],
);

/**
 * Unused since Discover was removed (2026-12-22, design section 5): nothing
 * reads or writes it. Kept, with its rows, so that no migration deletes data.
 */
export const feedItem = sqliteTable(
  'feed_item',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => household.id),
    source: text('source').notNull(),
    url: text('url').notNull(),
    feedTitle: text('feed_title').notNull(),
    feedImageUrl: text('feed_image_url'),
    publishedAt: text('published_at'),
    firstSeenAt: text('first_seen_at').notNull(),
    /** When its page was read; null until then. */
    checkedAt: text('checked_at'),
    hasRecipe: integer('has_recipe', { mode: 'boolean' }).notNull().default(false),
    /** The page's name and image URL, not its recipe. */
    preview: text('preview', { mode: 'json' }).$type<{
      title: string | null;
      imageUrl: string | null;
    }>(),
    hiddenAt: text('hidden_at'),
  },
  (t) => [uniqueIndex('feed_item_url_unique').on(t.householdId, t.url)],
);

/**
 * The calendar feed's secret (design section 5, Calendar feed): at most one row,
 * none until someone makes the link. A new link replaces `token`.
 */
export const calendarFeed = sqliteTable('calendar_feed', {
  householdId: text('household_id')
    .primaryKey()
    .references(() => household.id),
  /** 32 random bytes, base64url: the secret part of `/calendar/<token>.ics`. */
  token: text('token').notNull(),
  createdAt: text('created_at').notNull(),
});

/**
 * A browser that has opened the app (design section 5, Usage log). `id` is the
 * random value of its device cookie. Never shown in the app.
 */
export const device = sqliteTable('device', {
  id: text('id').primaryKey(),
  householdId: text('household_id')
    .notNull()
    .references(() => household.id),
  firstSeenAt: text('first_seen_at').notNull(),
  lastSeenAt: text('last_seen_at').notNull(),
  /** What the browser says it is, as last sent. */
  userAgent: text('user_agent').notNull().default(''),
});

/**
 * The usage log (design section 5, Usage log): one row per event, only ever
 * added. The ids are plain text, not references, so an event outlives a dish,
 * cook, person or device that is later removed.
 */
export const usageEvent = sqliteTable(
  'usage_event',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => household.id),
    /** Microseconds since the start of 1970 (UTC), by the server's clock. */
    eventTime: integer('event_time').notNull(),
    /** Minutes the household's time zone was ahead of UTC then (-480 for Pacific standard time). */
    eventUtcOffsetMin: integer('event_utc_offset_min').notNull(),
    /** The household's date then, YYYY-MM-DD: the "today" the app was showing. */
    eventDtLocal: text('event_dt_local').notNull(),
    /** A key of USAGE_EVENTS (shared/usage.ts). */
    name: text('name').notNull(),
    /** `server` for a change, `device` for what the page reported. */
    source: text('source').notNull(),
    /** The build that recorded it: a git commit, or `dev`. */
    appVersion: text('app_version').notNull(),
    /** Shared by a page's report and the change it led to. */
    actionId: text('action_id'),
    deviceId: text('device_id'),
    /** The name picked in "who are you?" on that device: who entered it. */
    personId: text('person_id'),
    /** `phone` or `desktop`. */
    layout: text('layout'),
    /** A route's pattern, never an address. */
    screen: text('screen'),
    dishId: text('dish_id'),
    cookId: text('cook_id'),
    /** The day on the Plan it was about, YYYY-MM-DD in the household's calendar. */
    planDtLocal: text('plan_dt_local'),
    /** Whose row a rating is, the person added or edited, the person picked. */
    subjectPersonId: text('subject_person_id'),
    /** A small object whose keys are fixed for each event; never typed text. */
    detail: text('detail', { mode: 'json' })
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'`),
  },
  (t) => [
    index('usage_event_time_idx').on(t.eventTime),
    index('usage_event_name_idx').on(t.name),
    check('usage_event_source', sql`${t.source} IN ('server', 'device')`),
  ],
);
