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
import type { Recipe, StoredPreview } from '../../shared/types';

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
  },
  (t) => [uniqueIndex('dish_name_unique').on(t.householdId, t.nameKey)],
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
 * A new recipe a source's feed listed (design section 5, Discover). Not a
 * dish: saving one creates an ordinary dish that links to `url`.
 */
export const feedItem = sqliteTable(
  'feed_item',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => household.id),
    /** Key of a source in shared/sources.ts. */
    source: text('source').notNull(),
    /** cleanFeedLink(link): no fragment or tracking parameters. */
    url: text('url').notNull(),
    feedTitle: text('feed_title').notNull(),
    feedImageUrl: text('feed_image_url'),
    publishedAt: text('published_at'),
    firstSeenAt: text('first_seen_at').notNull(),
    /** When its page was read; null until then. */
    checkedAt: text('checked_at'),
    hasRecipe: integer('has_recipe', { mode: 'boolean' }).notNull().default(false),
    /** The page's name and image URL, for the card; not its recipe (design section 5). */
    preview: text('preview', { mode: 'json' }).$type<StoredPreview>(),
    /** Set by "Not for us" (design 6.9). */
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
