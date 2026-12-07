/**
 * The usage log (design section 5, Usage log): the household's own record of
 * what in the app is used, on which device and entered under whose name. It is
 * kept in the app's database on the home machine and shown nowhere in the app.
 *
 *   c.var.usage.record('cook_added', { cookId, dishId, planDate });
 *
 * A route calls `record` after a change has succeeded, so the log cannot
 * disagree with the data. The log keeps its own failures to itself (a line in
 * the server's output): a change never fails, and no request is ever answered
 * differently, because the log could not be written.
 *
 * What an event may carry is fixed by the contract (shared/usage.ts) and
 * checked here on the way in, so typed text is never recorded.
 */
import { randomUUID } from 'node:crypto';
import { eq, max } from 'drizzle-orm';
import type { Context } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { matchedRoutes } from 'hono/route';
import type { z } from 'zod';
import { isIsoDate, todayIn, utcOffsetMinutes } from '../shared/dates';
import {
  parseUsageDetail,
  ReportedEvent,
  USAGE_EVENTS,
  USAGE_HEADERS,
  USAGE_MAX_AGE_MS,
  UsageAppVersion,
  UsageId,
  UsageLayout,
  UsageScreen,
  type ErrorCode,
  type HouseholdRow,
  type ServerEventName,
  type UsageAbout,
  type UsageDetail,
  type UsageEventName,
} from '../shared/types';
import type { AppEnv } from './context';
import type { Db } from './db/client';
import { device, usageEvent } from './db/schema';

/** The device cookie: a random id the page's scripts cannot read. */
export const DEVICE_COOKIE = 'cp_device';
/** How long the cookie is kept; every visit renews it. Browsers allow no longer. */
const DEVICE_COOKIE_SECONDS = 400 * 24 * 60 * 60;
/** The most of a browser's description of itself that is kept. */
const USER_AGENT_MAX = 400;

type EventRow = typeof usageEvent.$inferInsert;

/** The build to record when none was handed to the app, or what was handed is not one. */
export function appVersionFrom(value: string | undefined): string {
  const parsed = UsageAppVersion.safeParse(value?.trim());
  return parsed.success ? parsed.data : 'dev';
}

/**
 * One event's time, three ways (design section 5, Time): microseconds since
 * 1970 UTC, the household's offset from UTC then in minutes, and the
 * household's date then.
 */
export function eventTimes(timezone: string, micros: number) {
  const at = new Date(Math.floor(micros / 1000));
  return {
    eventTime: micros,
    eventUtcOffsetMin: utcOffsetMinutes(timezone, at),
    eventDtLocal: todayIn(timezone, at),
  };
}

/** The log itself: one for the app, shared by every request. */
export interface UsageLog {
  db: Db;
  /** The server's build. */
  appVersion: string;
  /** Now, in microseconds since 1970 UTC, by the app's clock. */
  now(): number;
  /** The time for an event the server records: never the same value twice. */
  nextServerTime(): number;
}

export function createUsageLog(deps: { db: Db; clock: () => Date; appVersion: string }): UsageLog {
  const { db, clock } = deps;
  let last: number | null = null;
  const now = () => clock().getTime() * 1000;
  return {
    db,
    appVersion: appVersionFrom(deps.appVersion),
    now,
    nextServerTime() {
      // Start after the latest event already stored, so a restart with the
      // clock set back still gives every event a later time than the last.
      last ??=
        db
          .select({ latest: max(usageEvent.eventTime) })
          .from(usageEvent)
          .where(eq(usageEvent.source, 'server'))
          .get()?.latest ?? 0;
      last = Math.max(now(), last + 1);
      return last;
    },
  };
}

/** `record`'s last argument: left out for an event that carries no detail. */
type DetailArgs<N extends UsageEventName> =
  Record<string, never> extends UsageDetail<N>
    ? [detail?: UsageDetail<N>]
    : [detail: UsageDetail<N>];

/** What a route handler has as `c.var.usage`. */
export interface Usage {
  /** Record a change that has just succeeded. Never throws. */
  record<N extends ServerEventName>(name: N, about?: UsageAbout, ...detail: DetailArgs<N>): void;
  /** Record that this request, a change, was refused with a contract error code. */
  refused(code: ErrorCode): void;
  /** Record what the page reported (`POST /api/usage`): the good events of the batch. */
  report(batch: { appVersion: string; events: unknown[] }): void;
  /**
   * `GET /api/bootstrap`: give the browser its device cookie if it has none,
   * or note that its device was seen again.
   */
  touchDevice(): void;
}

/** A request header, if it holds what its shape allows; otherwise null. */
function header(c: Context, name: string, shape: z.ZodType<string>): string | null {
  const parsed = shape.safeParse(c.req.header(name));
  return parsed.success ? parsed.data : null;
}

function complain(what: string, e: unknown) {
  console.error(`Usage log: could not ${what}:`, e instanceof Error ? e.message : e);
}

const CHANGES = /^(POST|PUT|PATCH|DELETE)$/;

/** A part of an address, read back from its percent-encoding; null if it cannot be. */
function decoded(part: string | undefined): string | null {
  if (part === undefined) return null;
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
}

const idOrNull = (value: string | null): string | null =>
  value !== null && UsageId.safeParse(value).success ? value : null;

/**
 * What a refused change was about, from the ids in its address: `route` is
 * the route's pattern (`/cooks/:id/feedback/:personId`) and `path` the address
 * asked for, both without `/api`.
 */
export function aboutFromAddress(
  route: string,
  path: string,
): { about: UsageAbout; itemId: string | null } {
  const pattern = route.split('/');
  const actual = path.split('/');
  const param = (name: string) => {
    const i = pattern.indexOf(`:${name}`);
    return i < 0 ? null : decoded(actual[i]);
  };
  const id = idOrNull(param('id'));
  const about: UsageAbout = {};
  let itemId: string | null = null;
  switch (pattern[1]) {
    case 'dishes':
      about.dishId = id;
      break;
    case 'cooks':
      about.cookId = id;
      about.subjectPersonId = idOrNull(param('personId'));
      break;
    case 'people':
      about.subjectPersonId = id;
      break;
    case 'days': {
      const date = param('date');
      about.planDate = date !== null && isIsoDate(date) ? date : null;
      break;
    }
    case 'new-recipes':
    case 'photos':
      itemId = id;
      break;
  }
  return { about, itemId };
}

/** The usage log as one request sees it: who and where it came from, read once. */
export function usageFor(log: UsageLog, c: Context<AppEnv>, household: HouseholdRow): Usage {
  const { db } = log;
  const deviceId = idOrNull(getCookie(c, DEVICE_COOKIE) ?? null);
  const from = {
    deviceId,
    personId: header(c, USAGE_HEADERS.person, UsageId),
    layout: header(c, USAGE_HEADERS.layout, UsageLayout),
    screen: header(c, USAGE_HEADERS.screen, UsageScreen),
  };
  const actionId = header(c, USAGE_HEADERS.action, UsageId);

  const row = (
    name: UsageEventName,
    micros: number,
    about: UsageAbout,
    detail: object,
    extra: Pick<EventRow, 'appVersion' | 'actionId'>,
  ): EventRow => ({
    id: randomUUID(),
    householdId: household.id,
    ...eventTimes(household.timezone, micros),
    name,
    source: USAGE_EVENTS[name].source,
    ...extra,
    ...from,
    dishId: about.dishId ?? null,
    cookId: about.cookId ?? null,
    planDtLocal: about.planDate ?? null,
    subjectPersonId: about.subjectPersonId ?? null,
    detail: detail as Record<string, unknown>,
  });

  function write(name: ServerEventName, about: UsageAbout, given: unknown) {
    try {
      const detail = parseUsageDetail(name, given);
      if (!detail) throw new Error('its detail is not what the contract allows');
      db.insert(usageEvent)
        .values(
          row(name, log.nextServerTime(), about, detail, { appVersion: log.appVersion, actionId }),
        )
        .run();
    } catch (e) {
      complain(`record ${name}`, e);
    }
  }

  return {
    record(name, about = {}, ...detail) {
      write(name, about, detail[0]);
    },

    refused(code) {
      try {
        const method = c.req.method;
        if (!CHANGES.test(method)) return;
        // The route that would have made the change, not a middleware in front of it.
        const routes = matchedRoutes(c).filter((r) => r.method !== 'ALL');
        const route = (routes[routes.length - 1]?.path ?? '/api/*').replace(/^\/api(?=\/)/, '');
        // Not changes: the log's own input, and the tests' reset.
        if (route === '/usage' || route.startsWith('/__test')) return;
        const { about, itemId } = aboutFromAddress(route, c.req.path.replace(/^\/api(?=\/)/, ''));
        write('change_refused', about, { method, route, code, ...(itemId ? { itemId } : {}) });
      } catch (e) {
        complain('record a refused change', e);
      }
    },

    report(batch) {
      try {
        const arrived = log.now();
        const rows: EventRow[] = [];
        for (const raw of batch.events) {
          const event = ReportedEvent.safeParse(raw);
          if (!event.success) continue;
          const detail = parseUsageDetail(event.data.name, event.data.detail);
          if (!detail) continue;
          // The moment the batch arrived, less how long ago the page says it
          // happened: held between nothing and a day.
          const ago = Math.min(Math.max(event.data.agoMs, 0), USAGE_MAX_AGE_MS);
          rows.push(
            row(event.data.name, arrived - Math.round(ago * 1000), event.data.about ?? {}, detail, {
              appVersion: appVersionFrom(batch.appVersion),
              actionId: event.data.actionId ?? null,
            }),
          );
        }
        if (rows.length > 0) db.insert(usageEvent).values(rows).run();
      } catch (e) {
        complain('record what the page reported', e);
      }
    },

    touchDevice() {
      try {
        const seenAt = new Date(Math.floor(log.now() / 1000)).toISOString();
        const userAgent = (c.req.header('user-agent') ?? '').slice(0, USER_AGENT_MAX);
        const known = deviceId
          ? db.select({ id: device.id }).from(device).where(eq(device.id, deviceId)).get()
          : undefined;
        let id: string;
        if (known) {
          id = known.id;
          db.update(device).set({ lastSeenAt: seenAt, userAgent }).where(eq(device.id, id)).run();
        } else {
          // Only the app's own pages are devices. The container's health check
          // asks for this address every 30 seconds with no cookie; it sends no
          // layout, so it is never given one.
          if (!from.layout) return;
          // A cookie whose row is gone (the data was reset) keeps its id.
          id = deviceId ?? randomUUID();
          db.insert(device)
            .values({
              id,
              householdId: household.id,
              firstSeenAt: seenAt,
              lastSeenAt: seenAt,
              userAgent,
            })
            .run();
        }
        const forwarded = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim();
        setCookie(c, DEVICE_COOKIE, id, {
          path: '/api',
          httpOnly: true,
          sameSite: 'Lax',
          secure: (forwarded ?? new URL(c.req.url).protocol.slice(0, -1)) === 'https',
          maxAge: DEVICE_COOKIE_SECONDS,
        });
      } catch (e) {
        complain('note the device', e);
      }
    },
  };
}

/**
 * Called wherever a request is answered with one of the contract's error
 * codes (errors.ts): a refused change is an event of its own.
 */
export function recordRefusal(c: Context, code: ErrorCode): void {
  const usage = (c as Context<AppEnv>).var.usage as Usage | undefined;
  usage?.refused(code);
}
