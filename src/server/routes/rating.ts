/**
 * A3 Rating (Phase 2). Design sections 6.2, 7.
 *
 *   GET    /days/:date                      DaySheet
 *   GET    /still-to-rate?person=           StillToRateView
 *   PUT    /cooks/:id/feedback/:personId    FeedbackPatch → stored feedback, or null
 *   POST   /cooks/:id/photos                multipart `file` → Photo
 *   DELETE /photos/:id                      204
 *
 * Behaves exactly like the fake Api (src/web/api/fake/index.ts): same checks in
 * the same order, same error codes and messages.
 */
import { and, eq } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { isIsoDate } from '../../shared/dates';
import { checkFeedbackAllowed, isFeedbackEmpty } from '../../shared/rules';
import {
  FeedbackPatch,
  StillToRateQuery,
  type DaySheetCook,
  type FeedbackRow,
  type HouseholdRow,
  type PhotoRow,
  type UsageAbout,
  type UsageDetail,
} from '../../shared/types';
import { serverPhotoUrls } from '../../shared/views';
import type { AppEnv } from '../context';
import type { Db } from '../db/client';
import { enforce, HttpError, jsonBody, notFound, parse } from '../errors';
import { cook, feedback, person, photo } from '../db/schema';
import { readUpload } from '../photos';

/** The stored-feedback shape the sheet uses (`StoredFeedback` in src/web/api/types). */
type StoredFeedback = DaySheetCook['feedback'][number];

/** The database or a transaction on it. */
type Vars = { db: Pick<Db, 'select'>; household: HouseholdRow };

/** The cook, if it is in this household. */
function findCook({ db, household }: Vars, id: string) {
  return (
    db
      .select()
      .from(cook)
      .where(and(eq(cook.id, id), eq(cook.householdId, household.id)))
      .get() ?? notFound('dish on that day')
  );
}

function findPerson({ db, household }: Vars, id: string) {
  return (
    db
      .select({ id: person.id })
      .from(person)
      .where(and(eq(person.id, id), eq(person.householdId, household.id)))
      .get() ?? notFound('person')
  );
}

/** Tell the usage log about a saved rating, if anything in it changed. */
function record(
  c: Context<AppEnv>,
  saved: { about: UsageAbout; detail: UsageDetail<'feedback_set'> } | null,
) {
  if (saved) c.var.usage.record('feedback_set', saved.about, saved.detail);
}

export function ratingRoutes() {
  const r = new Hono<AppEnv>();

  // DaySheet: every household member, that day's cooks in the order they were added.
  r.get('/days/:date', (c) => {
    const date = c.req.param('date');
    if (!isIsoDate(date)) throw new HttpError('invalid', 'Expected a date like 2026-11-10.');
    return c.json(c.var.views().daySheet(date, c.var.today));
  });

  // StillToRateView: the last seven days' dinners this person has given no stars
  // to (design section 5, Still to rate). Worked out on every request.
  r.get('/still-to-rate', (c) => {
    const { person: personId } = parse(StillToRateQuery, { person: c.req.query('person') });
    return c.json(c.var.views().stillToRate(personId, c.var.today));
  });

  // FeedbackPatch → stored feedback, or null when emptied (row deleted).
  r.put('/cooks/:id/feedback/:personId', async (c) => {
    const patch = await jsonBody(c, FeedbackPatch);
    const cookId = c.req.param('id');
    const personId = c.req.param('personId');
    const { db } = c.var;

    // Synchronous (better-sqlite3), so the read-merge-write cannot interleave
    // with another save of a different field on the same row.
    // What the usage log is told once the save has gone through.
    let saved: { about: UsageAbout; detail: UsageDetail<'feedback_set'> } | null = null;
    const stored = db.transaction((tx): StoredFeedback | null => {
      const vars = { db: tx, household: c.var.household };
      const row = findCook(vars, cookId);
      findPerson(vars, personId);
      enforce(checkFeedbackAllowed(row.date, c.var.today));

      const where = and(eq(feedback.cookId, cookId), eq(feedback.personId, personId));
      const current: FeedbackRow = tx.select().from(feedback).where(where).get() ?? {
        cookId,
        personId,
        stars: null,
        comment: '',
        madeIt: false,
        updatedAt: c.var.now(),
      };
      const next: FeedbackRow = {
        ...current,
        ...(patch.stars !== undefined ? { stars: patch.stars } : {}),
        ...(patch.comment !== undefined ? { comment: patch.comment } : {}),
        ...(patch.madeIt !== undefined ? { madeIt: patch.madeIt } : {}),
        updatedAt: c.var.now(),
      };
      // Whose row it is, which of the three changed and the new stars: never the comment.
      const changed = {
        starsChanged: next.stars !== current.stars,
        commentChanged: next.comment !== current.comment,
        madeItChanged: next.madeIt !== current.madeIt,
      };
      if (changed.starsChanged || changed.commentChanged || changed.madeItChanged) {
        saved = {
          about: { cookId, dishId: row.dishId, planDate: row.date, subjectPersonId: personId },
          detail: { ...changed, stars: next.stars },
        };
      }

      if (isFeedbackEmpty(next)) {
        tx.delete(feedback).where(where).run();
        return null;
      }
      const { stars, comment, madeIt, updatedAt } = next;
      tx.insert(feedback)
        .values(next)
        .onConflictDoUpdate({
          target: [feedback.cookId, feedback.personId],
          set: { stars, comment, madeIt, updatedAt },
        })
        .run();
      return { personId, stars, comment, madeIt };
    });
    record(c, saved);
    return c.json(stored);
  });

  // Add a cook photo (multipart field `file`) → Photo; refused for future cooks.
  r.post('/cooks/:id/photos', async (c) => {
    const target = findCook(c.var, c.req.param('id'));
    enforce(checkFeedbackAllowed(target.date, c.var.today));
    const bytes = await readUpload(c);

    const row: PhotoRow = {
      id: c.var.newId(),
      householdId: c.var.household.id,
      cookId: target.id,
      dishId: null,
      sourceUrl: null,
      createdAt: c.var.now(),
    };
    await c.var.photos.save(row.id, bytes); // throws `invalid` for non-images
    try {
      c.var.db.insert(photo).values(row).run();
    } catch (e) {
      // The cook may have been removed while the photo was being processed.
      await c.var.photos.remove(row.id);
      if ((e as { code?: string }).code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
        notFound('dish on that day');
      }
      throw e;
    }
    c.var.usage.record('cook_photo_added', {
      cookId: target.id,
      dishId: target.dishId,
      planDate: target.date,
    });
    return c.json(serverPhotoUrls(row));
  });

  // Remove a photo (row, then files). A cook photo or a dish's own photo.
  r.delete('/photos/:id', async (c) => {
    const { db, household } = c.var;
    const where = and(eq(photo.id, c.req.param('id')), eq(photo.householdId, household.id));
    const existing = db.select().from(photo).where(where).get() ?? notFound('photo');
    const ofCook = existing.cookId
      ? db.select().from(cook).where(eq(cook.id, existing.cookId)).get()
      : undefined;
    db.delete(photo).where(where).run();
    await c.var.photos.remove(existing.id);
    if (ofCook) {
      c.var.usage.record('cook_photo_removed', {
        cookId: ofCook.id,
        dishId: ofCook.dishId,
        planDate: ofCook.date,
      });
    } else {
      c.var.usage.record('dish_photo_removed', { dishId: existing.dishId });
    }
    return c.body(null, 204);
  });

  return r;
}
