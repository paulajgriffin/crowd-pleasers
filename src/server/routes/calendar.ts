/**
 * The calendar feed (design section 5, Calendar feed; 6.7). Added 2026-11-30.
 *
 * - `GET /api/calendar`, `POST /api/calendar`: the feed's path, and making a
 *   new link (which replaces the old one), behind Cloudflare Access as usual.
 * - `GET /calendar/<token>.ics`: the feed itself, outside Access (design
 *   section 9, Access), so the token is all that guards it.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, isNotNull, max, min } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { buildCalendar, calendarFeedPath, calendarTokenFromFile } from '../../shared/calendar';
import { hasRecipeText } from '../../shared/recipe';
import type { CalendarLink } from '../../shared/types';
import type { AppEnv } from '../context';
import { calendarFeed, cook, dayNote, dish } from '../db/schema';

type C = Context<AppEnv>;

function currentToken(c: C): string | null {
  const { db, household } = c.var;
  return (
    db
      .select({ token: calendarFeed.token })
      .from(calendarFeed)
      .where(eq(calendarFeed.householdId, household.id))
      .get()?.token ?? null
  );
}

const link = (token: string | null): CalendarLink => ({
  path: token ? calendarFeedPath(token) : null,
});

export function calendarRoutes() {
  const r = new Hono<AppEnv>();

  r.get('/calendar', (c) => c.json(link(currentToken(c))));

  // Make the link, or a new one in place of the old: the old address stops working.
  r.post('/calendar', (c) => {
    const { db, household } = c.var;
    const token = randomBytes(32).toString('base64url');
    db.insert(calendarFeed)
      .values({ householdId: household.id, token, createdAt: c.var.now() })
      .onConflictDoUpdate({
        target: calendarFeed.householdId,
        set: { token, createdAt: c.var.now() },
      })
      .run();
    c.var.usage.record('calendar_link_made');
    return c.json(link(token));
  });

  return r;
}

/** True when `given` is the stored token, compared in constant time. */
function sameToken(given: string, stored: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(stored);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The app's address as the calendar app reached it, for links in the events. */
function originOf(c: C): string {
  const url = new URL(c.req.url);
  const proto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim();
  const host = c.req.header('host') ?? url.host;
  return `${proto === 'https' || proto === 'http' ? proto : url.protocol.slice(0, -1)}://${host}`;
}

/** Mounted at /calendar, outside /api. */
export function calendarFeedRoutes() {
  const r = new Hono<AppEnv>();

  r.get('/:file', (c) => {
    const given = calendarTokenFromFile(c.req.param('file'));
    const stored = currentToken(c);
    if (!given || !stored || !sameToken(given, stored)) return c.notFound();

    // Every day the household has planned: from its first dish or note to its last.
    const { db, household, today } = c.var;
    const cooks = db
      .select({ from: min(cook.date), to: max(cook.date) })
      .from(cook)
      .where(eq(cook.householdId, household.id))
      .get();
    const notes = db
      .select({ from: min(dayNote.date), to: max(dayNote.date) })
      .from(dayNote)
      .where(eq(dayNote.householdId, household.id))
      .get();
    const froms = [cooks?.from, notes?.from].filter((d): d is string => !!d).sort();
    const tos = [cooks?.to, notes?.to].filter((d): d is string => !!d).sort();
    const days =
      froms.length > 0 ? c.var.views().plan(froms[0]!, tos[tos.length - 1]!, today).days : [];

    // The dishes with a stored recipe: the first on a day is that day's location.
    // A recipe that holds details alone is not one to cook from (design section 5, Dish details).
    const withRecipe = new Set(
      db
        .select({ id: dish.id, recipe: dish.recipe })
        .from(dish)
        .where(and(eq(dish.householdId, household.id), isNotNull(dish.recipe)))
        .all()
        .filter((d) => hasRecipeText(d.recipe))
        .map((d) => d.id),
    );
    const body = buildCalendar({
      days,
      householdId: household.id,
      origin: originOf(c),
      hasRecipe: (dishId) => withRecipe.has(dishId),
      now: new Date(c.var.now()),
    });
    return c.body(body, 200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="crowd-pleasers.ics"',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
      'Referrer-Policy': 'no-referrer',
    });
  });

  return r;
}
