/**
 * Internal pages' routes (design 6.13): for whoever runs the app, not for the
 * household as users. The only reader of the usage log.
 *
 * GET /api/internal/dash?days=7|30|90|all — the usage dashboards, built by the
 * shared rules (src/shared/dash.ts) from every event of the household and its
 * rows. Reads only.
 */
import { asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { buildDash, DASH_DEFAULT_DAYS, DashDays, type DashEvent } from '../../shared/dash';
import type { AppEnv } from '../context';
import { loadRows } from '../db/rows';
import { usageEvent } from '../db/schema';
import { parse } from '../errors';

export function internalRoutes() {
  const r = new Hono<AppEnv>();
  r.get('/internal/dash', (c) => {
    const days = parse(DashDays, c.req.query('days') ?? DASH_DEFAULT_DAYS);
    const { db, household, today } = c.var;
    const events: DashEvent[] = db
      .select({
        name: usageEvent.name,
        source: usageEvent.source,
        eventTime: usageEvent.eventTime,
        eventDtLocal: usageEvent.eventDtLocal,
        actionId: usageEvent.actionId,
        deviceId: usageEvent.deviceId,
        personId: usageEvent.personId,
        layout: usageEvent.layout,
        screen: usageEvent.screen,
        dishId: usageEvent.dishId,
        cookId: usageEvent.cookId,
        planDtLocal: usageEvent.planDtLocal,
        subjectPersonId: usageEvent.subjectPersonId,
        detail: usageEvent.detail,
      })
      .from(usageEvent)
      .where(eq(usageEvent.householdId, household.id))
      .orderBy(asc(usageEvent.eventTime))
      .all();
    return c.json(buildDash(events, loadRows(db, household), today, days));
  });
  return r;
}
