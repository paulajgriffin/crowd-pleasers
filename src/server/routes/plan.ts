/**
 * A2 Plan and cooks (Phase 2). Design sections 6.1, 6.3, 7.
 *
 *   GET    /plan?from=&to=   PlanView: every date in the range, empty days included
 *   POST   /cooks            CookCreate → CookCard; conflict if already on that day
 *   GET    /cooks/:id        CookSummary
 *   PATCH  /cooks/:id        CookMove → CookCard: move (checkMoveCook) and/or place in the day
 *   DELETE /cooks/:id        204; also deletes its feedback and photos (rows and files)
 *   PUT    /days/:date/note  DayNoteSet → DayNote, or null when the text was empty (removed)
 *   PATCH  /days/:date/note  DayNoteMove → DayNote; conflict if the target day has a note
 *   DELETE /days/:date/note  204, whether or not there was a note
 *
 * Responses come from `c.var.views()` and errors match the fake Api
 * (src/web/api/fake/index.ts), so the screens cannot tell the two apart.
 */
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { daysBetween, isIsoDate } from '../../shared/dates';
import {
  byDayOrder,
  checkAddCook,
  checkMoveCook,
  checkMoveNote,
  nextPosition,
  noteKind,
  placeInDay,
} from '../../shared/rules';
import {
  CookCreate,
  CookMove,
  DayNoteMove,
  DayNoteSet,
  type CookRow,
  type DayNote,
  type IsoDate,
} from '../../shared/types';
import type { AppEnv } from '../context';
import type { Db } from '../db/client';
import { cook, dayNote, dish, feedback, photo } from '../db/schema';
import { enforce, HttpError, jsonBody, notFound } from '../errors';

/** The longest range one plan request may ask for (the Plan screen asks for weeks). */
export const MAX_PLAN_DAYS = 366;

const BAD_DATE = 'Expected a date like 2026-11-10.';

/** A real calendar date (the contract's IsoDate only checks the shape). */
function checkDate(value: string | undefined): IsoDate {
  if (value === undefined || !isIsoDate(value)) throw new HttpError('invalid', BAD_DATE);
  return value;
}

function isUniqueViolation(e: unknown): boolean {
  return (e as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE';
}

function isPrimaryKeyViolation(e: unknown): boolean {
  return (e as { code?: string }).code === 'SQLITE_CONSTRAINT_PRIMARYKEY';
}

function findCook(db: Db, householdId: string, id: string): CookRow {
  return (
    db
      .select()
      .from(cook)
      .where(and(eq(cook.id, id), eq(cook.householdId, householdId)))
      .get() ?? notFound('dish on that day')
  );
}

function dishOnDay(db: Db, dishId: string, date: IsoDate, exceptCookId?: string): boolean {
  const found = db
    .select({ id: cook.id })
    .from(cook)
    .where(and(eq(cook.dishId, dishId), eq(cook.date, date)))
    .all();
  return found.some((c) => c.id !== exceptCookId);
}

/** A day's cooks in the day's order (design 6.1), as the views sort them. */
function cooksOnDay(db: Db, householdId: string, date: IsoDate) {
  return db
    .select({ id: cook.id, position: cook.position, createdAt: cook.createdAt })
    .from(cook)
    .where(and(eq(cook.householdId, householdId), eq(cook.date, date)))
    .all()
    .sort(byDayOrder);
}

export function planRoutes() {
  const r = new Hono<AppEnv>();

  r.get('/plan', (c) => {
    const from = checkDate(c.req.query('from'));
    const to = checkDate(c.req.query('to'));
    if (to < from) {
      throw new HttpError('invalid', 'The end date must be on or after the start date.');
    }
    if (daysBetween(from, to) + 1 > MAX_PLAN_DAYS) {
      throw new HttpError('invalid', `Ask for at most ${MAX_PLAN_DAYS} days at a time.`);
    }
    return c.json(c.var.views().plan(from, to, c.var.today));
  });

  r.post('/cooks', async (c) => {
    const { db, household } = c.var;
    const data = await jsonBody(c, CookCreate);
    const date = checkDate(data.date);
    const found = db
      .select({ id: dish.id, archivedAt: dish.archivedAt })
      .from(dish)
      .where(and(eq(dish.id, data.dishId), eq(dish.householdId, household.id)))
      .get();
    if (!found) notFound('dish');
    const addCheck = checkAddCook({ dishAlreadyOnDay: dishOnDay(db, data.dishId, date) });
    enforce(addCheck);
    const id = c.var.newId();
    try {
      db.insert(cook)
        .values({
          id,
          householdId: household.id,
          dishId: data.dishId,
          date,
          position: nextPosition(cooksOnDay(db, household.id, date)),
          createdAt: c.var.now(),
        })
        .run();
    } catch (e) {
      // Two adds of the same dish at once: the unique index catches the second.
      if (isUniqueViolation(e)) enforce(checkAddCook({ dishAlreadyOnDay: true }));
      throw e;
    }
    // Putting an archived dish on a day restores it (design section 5).
    db.update(dish).set({ archivedAt: null }).where(eq(dish.id, data.dishId)).run();
    c.var.usage.record('cook_added', { cookId: id, dishId: data.dishId, planDate: date });
    if (found?.archivedAt != null) c.var.usage.record('dish_restored', { dishId: data.dishId });
    return c.json(c.var.views().cookCard(id)!);
  });

  r.get('/cooks/:id', (c) => {
    return c.json(c.var.views().cookSummary(c.req.param('id')) ?? notFound('dish on that day'));
  });

  r.patch('/cooks/:id', async (c) => {
    const { db, household } = c.var;
    const data = await jsonBody(c, CookMove);
    const date = checkDate(data.date);
    const current = findCook(db, household.id, c.req.param('id'));
    const sameDay = date === current.date;
    // Same day and no place given: nothing to do.
    if (sameDay && data.index === undefined) return c.json(c.var.views().cookCard(current.id)!);
    const moveArgs = {
      targetDate: date,
      today: c.var.today,
      hasActivity: c.var.views().cookStatsOf(current.id).hasActivity,
    };
    // Reordering within its own day is never refused (design 6.1).
    if (!sameDay) {
      enforce(
        checkMoveCook({
          ...moveArgs,
          dishAlreadyOnTarget: dishOnDay(db, current.dishId, date, current.id),
        }),
      );
    }
    const order = placeInDay(
      cooksOnDay(db, household.id, date).map((k) => k.id),
      current.id,
      data.index,
    );
    try {
      db.transaction((tx) => {
        tx.update(cook).set({ date }).where(eq(cook.id, current.id)).run();
        order.forEach((id, position) => {
          tx.update(cook).set({ position }).where(eq(cook.id, id)).run();
        });
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        enforce(checkMoveCook({ ...moveArgs, dishAlreadyOnTarget: true }));
      }
      throw e;
    }
    const about = { cookId: current.id, dishId: current.dishId, planDate: date };
    if (sameDay) c.var.usage.record('cook_reordered', about);
    else c.var.usage.record('cook_moved', about, { fromDate: current.date });
    return c.json(c.var.views().cookCard(current.id)!);
  });

  r.delete('/cooks/:id', async (c) => {
    const { db, household, photos } = c.var;
    const current = findCook(db, household.id, c.req.param('id'));
    const photoIds = db.transaction((tx) => {
      const ids = tx
        .select({ id: photo.id })
        .from(photo)
        .where(eq(photo.cookId, current.id))
        .all()
        .map((p) => p.id);
      tx.delete(feedback).where(eq(feedback.cookId, current.id)).run();
      tx.delete(photo).where(eq(photo.cookId, current.id)).run();
      tx.delete(cook).where(eq(cook.id, current.id)).run();
      return ids;
    });
    // Files go only once the rows are gone for good.
    await Promise.all(photoIds.map((id) => photos.remove(id)));
    c.var.usage.record('cook_removed', {
      cookId: current.id,
      dishId: current.dishId,
      planDate: current.date,
    });
    return c.body(null, 204);
  });

  // A day note (design 5, 6.1): one line per day, not a dish, never rated.
  r.put('/days/:date/note', async (c) => {
    const { db, household } = c.var;
    const date = checkDate(c.req.param('date'));
    const { text } = await jsonBody(c, DayNoteSet);
    const where = and(eq(dayNote.householdId, household.id), eq(dayNote.date, date));
    if (text === '') {
      const removed = db.delete(dayNote).where(where).returning({ text: dayNote.text }).get();
      // Its kind (leftovers, dining out, other) goes in the usage log, never its words.
      if (removed) {
        c.var.usage.record(
          'day_note_removed',
          { planDate: date },
          { kind: noteKind(removed.text) },
        );
      }
      return c.json(null);
    }
    const updatedAt = c.var.now();
    db.insert(dayNote)
      .values({ householdId: household.id, date, text, updatedAt })
      .onConflictDoUpdate({ target: [dayNote.householdId, dayNote.date], set: { text, updatedAt } })
      .run();
    c.var.usage.record('day_note_set', { planDate: date }, { kind: noteKind(text) });
    return c.json({ date, text } satisfies DayNote);
  });

  r.patch('/days/:date/note', async (c) => {
    const { db, household } = c.var;
    const from = checkDate(c.req.param('date'));
    const to = checkDate((await jsonBody(c, DayNoteMove)).date);
    const noteOn = (date: IsoDate) =>
      and(eq(dayNote.householdId, household.id), eq(dayNote.date, date));
    const current = db.select().from(dayNote).where(noteOn(from)).get() ?? notFound('note');
    if (to !== from) {
      enforce(
        checkMoveNote({ targetHasNote: !!db.select().from(dayNote).where(noteOn(to)).get() }),
      );
      try {
        db.update(dayNote).set({ date: to, updatedAt: c.var.now() }).where(noteOn(from)).run();
      } catch (e) {
        // Another note landed on the target meanwhile: the primary key catches it.
        if (isPrimaryKeyViolation(e)) enforce(checkMoveNote({ targetHasNote: true }));
        throw e;
      }
      c.var.usage.record(
        'day_note_moved',
        { planDate: to },
        { kind: noteKind(current.text), fromDate: from },
      );
    }
    return c.json({ date: to, text: current.text } satisfies DayNote);
  });

  r.delete('/days/:date/note', (c) => {
    const { db, household } = c.var;
    const date = checkDate(c.req.param('date'));
    const removed = db
      .delete(dayNote)
      .where(and(eq(dayNote.householdId, household.id), eq(dayNote.date, date)))
      .returning({ text: dayNote.text })
      .get();
    if (removed) {
      c.var.usage.record('day_note_removed', { planDate: date }, { kind: noteKind(removed.text) });
    }
    return c.body(null, 204);
  });

  return r;
}
