/**
 * Loading stored rows for the shared view builders (src/shared/views.ts).
 *
 * Routes build every response by loading the household's rows and calling
 * `createViews(rows, serverPhotoUrls)`, exactly as the fake Api does in the
 * browser, so the two can never disagree. The data set is small (design
 * section 5: ~1,000 dishes, a few thousand cooks); Phase 3 checks it stays fast.
 */
import { eq } from 'drizzle-orm';
import type { HouseholdRow } from '../../shared/types';
import { createViews, serverPhotoUrls, type Rows } from '../../shared/views';
import type { Db } from './client';
import {
  cook,
  dayNote,
  dish,
  dishTag,
  feedback,
  feedItem,
  person,
  photo,
  site,
  tag,
} from './schema';

/** Every row belonging to the household. */
export function loadRows(db: Db, household: HouseholdRow): Rows {
  const hid = household.id;
  const cooks = db.select().from(cook).where(eq(cook.householdId, hid)).all();
  return {
    household,
    people: db.select().from(person).where(eq(person.householdId, hid)).all(),
    dishes: db
      .select()
      .from(dish)
      .where(eq(dish.householdId, hid))
      .all()
      .map(({ nameKey: _key, ...d }) => d),
    tags: db
      .select()
      .from(tag)
      .where(eq(tag.householdId, hid))
      .all()
      .map(({ nameKey: _key, ...t }) => t),
    // dish_tag has no household column; scope it through its tag.
    dishTags: db
      .select({ dt: dishTag })
      .from(dishTag)
      .innerJoin(tag, eq(dishTag.tagId, tag.id))
      .where(eq(tag.householdId, hid))
      .all()
      .map((r) => r.dt),
    cooks,
    // feedback has no household column; scope it through its cook.
    feedback: db
      .select({ f: feedback })
      .from(feedback)
      .innerJoin(cook, eq(feedback.cookId, cook.id))
      .where(eq(cook.householdId, hid))
      .all()
      .map((r) => r.f),
    photos: db.select().from(photo).where(eq(photo.householdId, hid)).all(),
    dayNotes: db.select().from(dayNote).where(eq(dayNote.householdId, hid)).all(),
    sites: db.select().from(site).where(eq(site.householdId, hid)).all(),
    feedItems: db.select().from(feedItem).where(eq(feedItem.householdId, hid)).all(),
  };
}

/** Views over the household's current rows. Call per request; it is cheap. */
export function viewsFor(db: Db, household: HouseholdRow) {
  return createViews(loadRows(db, household), serverPhotoUrls);
}
