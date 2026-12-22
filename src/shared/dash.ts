/**
 * The usage dashboards at /internal/dash (design 6.13): their view, and the
 * pure rules that build it from the usage log's events and the household's
 * rows. Added 2026-12-09 at Paula's request.
 *
 * The server builds it from `usage_event` (routes/internal.ts); the fake Api,
 * which keeps no log, builds it from its rows and no events.
 */
import { z } from 'zod';
import { addDays, daysBetween, mondayOnOrBefore } from './dates';
import type { CookRow, FeedbackRow, IsoDate, PersonRow } from './types';

// ---------------------------------------------------------------------------
// The period

export const DashDays = z.enum(['7', '30', '90', 'all']);
export type DashDays = z.infer<typeof DashDays>;
export const DASH_DEFAULT_DAYS: DashDays = '30';

/** The first day of the period, or null for everything. */
export function dashFrom(days: DashDays, today: IsoDate): IsoDate | null {
  return days === 'all' ? null : addDays(today, -(Number(days) - 1));
}

// ---------------------------------------------------------------------------
// What the rules read

/** One row of `usage_event`, as the server selects it. */
export interface DashEvent {
  name: string;
  source: string;
  /** Microseconds since 1970, UTC. */
  eventTime: number;
  eventDtLocal: IsoDate;
  actionId: string | null;
  deviceId: string | null;
  personId: string | null;
  layout: string | null;
  screen: string | null;
  dishId: string | null;
  cookId: string | null;
  planDtLocal: IsoDate | null;
  subjectPersonId: string | null;
  detail: Record<string, unknown>;
}

export interface DashRows {
  people: Pick<PersonRow, 'id' | 'name'>[];
  cooks: Pick<CookRow, 'id' | 'date'>[];
  feedback: Pick<FeedbackRow, 'cookId' | 'personId' | 'stars'>[];
}

// ---------------------------------------------------------------------------
// The view

const Count = z.number().int().min(0);

/** Counts by key, in the order the page should show them. */
const Tally = z.array(z.object({ key: z.string(), count: Count }));
export type Tally = z.infer<typeof Tally>;

export const DashView = z.object({
  today: z.string(),
  days: DashDays,
  /** The period's first day, or null for everything. */
  from: z.string().nullable(),
  /** Events in the period, and the day of the log's first event. */
  eventCount: Count,
  logSince: z.string().nullable(),
  people: z.array(z.object({ id: z.string(), name: z.string() })),

  rating: z.object({
    /** Monday-to-Sunday weeks of the period, oldest first, past days only. */
    weeks: z.array(
      z.object({
        weekStart: z.string(),
        dinners: Count,
        rated: Count,
        /** Cooks each person gave stars to, by person id. */
        byPerson: z.record(z.string(), Count),
      }),
    ),
    /** Days from the dinner to the first stars on a person's row: `0`, `1`, `2-6`, `7+`. */
    lag: Tally,
    /** Name picked on the device, against whose row it is; null for none. */
    enteredBy: z.array(
      z.object({ by: z.string().nullable(), whose: z.string().nullable(), count: Count }),
    ),
    /** `phone`, `desktop` or `none`. */
    layout: Tally,
    sittings: z.object({ count: Count, medianMinutes: z.number().nullable() }),
    /** Past days in the last 14 with dinners and no stars at all, newest first. */
    unrated: z.array(z.object({ date: z.string(), dinners: Count })),
  }),

  planning: z.object({
    added: Count,
    /**
     * Where each added dish came from: a control (`box_add`, `box_drag`,
     * `search_result`, `new_dish`), `ideas_card:<shelf>`, or
     * `not_reported:<screen>`.
     */
    sources: Tally,
    /** Of the recipe box's, the suggested ones by reason: `never`, `shares`, `rested`. */
    suggested: Tally,
    /** Days from adding to the day: `past`, `0`, `1-2`, `3-6`, `7+`. */
    lead: Tally,
    changes: z.object({ added: Count, moved: Count, reordered: Count, removed: Count }),
    layout: Tally,
  }),

  recipes: z.object({
    /**
     * `discover` (only dishes saved from it before it was removed, 2026-12-22),
     * `link_recipe`, `link_only`, `no_link`.
     */
    created: Tally,
    shareSheetOpens: Count,
    /** The dish form opened by the browser bookmark (design 6.6). */
    bookmarkOpens: Count,
    previews: z.object({ total: Count, recipe: Count, name: Count, nothing: Count }),
    byHost: z.array(
      z.object({
        host: z.string(),
        total: Count,
        recipe: Count,
        name: Count,
        nothing: Count,
      }),
    ),
  }),

  friction: z.object({
    refused: z.array(
      z.object({ method: z.string(), route: z.string(), code: z.string(), count: Count }),
    ),
    searches: z.array(z.object({ screen: z.string(), total: Count, empty: Count })),
    cookPresses: z.object({ total: Count, short: Count }),
  }),
});
export type DashView = z.infer<typeof DashView>;

// ---------------------------------------------------------------------------
// The rules

/** A rating sitting ends at most this long after the sheet opened. */
export const SITTING_MINUTES = 30;
/** How far back "Days not rated" looks. */
export const UNRATED_LOOKBACK_DAYS = 14;
/** The most weeks the rating table shows for "everything". */
export const MAX_WEEKS = 26;

const RATE_SCREEN = '/days/:date/rate';
const FORM_SCREEN = '/dishes/new';

function tally(keys: Iterable<string>, order: readonly string[] = []): Tally {
  const counts = new Map<string, number>();
  for (const k of order) counts.set(k, 0);
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  const fixed = new Set(order);
  const rest = [...counts].filter(([k]) => !fixed.has(k)).sort((a, b) => b[1] - a[1]);
  return [...order.map((k) => [k, counts.get(k)!] as const), ...rest].map(([key, count]) => ({
    key,
    count,
  }));
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function lagBucket(days: number): string {
  if (days <= 0) return '0';
  if (days === 1) return '1';
  if (days <= 6) return '2-6';
  return '7+';
}

function leadBucket(days: number): string {
  if (days < 0) return 'past';
  if (days === 0) return '0';
  if (days <= 2) return '1-2';
  if (days <= 6) return '3-6';
  return '7+';
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** Build the dashboards for a period from every event in the log and the household's rows. */
export function buildDash(
  allEvents: DashEvent[],
  rows: DashRows,
  today: IsoDate,
  days: DashDays,
): DashView {
  const from = dashFrom(days, today);
  const inPeriod = (date: IsoDate | null) => date != null && (from == null || date >= from);
  const events = [...allEvents].sort((a, b) => a.eventTime - b.eventTime);
  const period = events.filter((e) => inPeriod(e.eventDtLocal));
  const named = (name: string) => period.filter((e) => e.name === name);

  return {
    today,
    days,
    from,
    eventCount: period.length,
    logSince: events[0]?.eventDtLocal ?? null,
    people: rows.people.map(({ id, name }) => ({ id, name })),
    rating: rating(events, named, rows, today, from),
    planning: planning(events, named),
    recipes: recipes(named),
    friction: friction(named),
  };
}

type Named = (name: string) => DashEvent[];

function rating(
  events: DashEvent[],
  named: Named,
  rows: DashRows,
  today: IsoDate,
  from: IsoDate | null,
): DashView['rating'] {
  // --- Per week, from the rows.
  const starsByCook = new Map<string, Set<string>>();
  for (const f of rows.feedback) {
    if (f.stars == null) continue;
    const s = starsByCook.get(f.cookId) ?? new Set<string>();
    s.add(f.personId);
    starsByCook.set(f.cookId, s);
  }
  const past = rows.cooks.filter((c) => c.date < today);
  const earliest = past.reduce<IsoDate | null>(
    (m, c) => (m == null || c.date < m ? c.date : m),
    null,
  );
  const cap = addDays(mondayOnOrBefore(today), -7 * (MAX_WEEKS - 1));
  let start = mondayOnOrBefore(from ?? earliest ?? today);
  if (start < cap) start = cap;
  const weeks: DashView['rating']['weeks'] = [];
  for (let w = start; w < today; w = addDays(w, 7)) {
    const end = addDays(w, 7);
    const cooks = past.filter(
      (c) => c.date >= w && c.date < end && (from == null || c.date >= from),
    );
    const byPerson: Record<string, number> = {};
    for (const p of rows.people) byPerson[p.id] = 0;
    let rated = 0;
    for (const c of cooks) {
      const who = starsByCook.get(c.id);
      if (!who?.size) continue;
      rated++;
      for (const id of who) byPerson[id] = (byPerson[id] ?? 0) + 1;
    }
    weeks.push({ weekStart: w, dinners: cooks.length, rated, byPerson });
  }

  // --- When stars come: the first stars on each person's row, in the period.
  const seen = new Set<string>();
  const lags: string[] = [];
  for (const e of events) {
    if (e.name !== 'feedback_set' || e.detail.stars == null || !e.cookId || !e.planDtLocal)
      continue;
    const key = `${e.cookId}|${e.subjectPersonId ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (from != null && e.eventDtLocal < from) continue;
    lags.push(lagBucket(daysBetween(e.planDtLocal, e.eventDtLocal)));
  }

  // --- Who enters whose, and on what.
  const feedback = named('feedback_set');
  const pairs = new Map<string, { by: string | null; whose: string | null; count: number }>();
  for (const e of feedback) {
    const key = `${e.personId ?? ''}|${e.subjectPersonId ?? ''}`;
    const p = pairs.get(key) ?? { by: e.personId, whose: e.subjectPersonId, count: 0 };
    p.count++;
    pairs.set(key, p);
  }

  // --- Sittings: the sheet opening, to the last stars on that device within the window.
  const windowUs = SITTING_MINUTES * 60 * 1_000_000;
  const durations: number[] = [];
  const opens = named('screen_opened').filter((e) => e.screen === RATE_SCREEN && e.deviceId);
  for (const open of opens) {
    const nextOpen = opens.find(
      (o) => o.deviceId === open.deviceId && o.eventTime > open.eventTime,
    )?.eventTime;
    const end = Math.min(open.eventTime + windowUs, nextOpen ?? Infinity);
    const sets = events.filter(
      (e) =>
        e.name === 'feedback_set' &&
        e.deviceId === open.deviceId &&
        e.eventTime >= open.eventTime &&
        e.eventTime < end,
    );
    if (sets.length === 0) continue;
    durations.push((sets[sets.length - 1]!.eventTime - open.eventTime) / 60_000_000);
  }
  const med = median(durations);

  // --- Days not rated, from the rows.
  const lookback = addDays(today, -UNRATED_LOOKBACK_DAYS);
  const byDate = new Map<IsoDate, { dinners: number; anyStars: boolean }>();
  for (const c of past) {
    if (c.date < lookback) continue;
    const d = byDate.get(c.date) ?? { dinners: 0, anyStars: false };
    d.dinners++;
    if (starsByCook.get(c.id)?.size) d.anyStars = true;
    byDate.set(c.date, d);
  }
  const unrated = [...byDate]
    .filter(([, d]) => !d.anyStars)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([date, d]) => ({ date, dinners: d.dinners }));

  return {
    weeks,
    lag: tally(lags, ['0', '1', '2-6', '7+']),
    enteredBy: [...pairs.values()].sort((a, b) => b.count - a.count),
    layout: tally(
      feedback.map((e) => e.layout ?? 'none'),
      ['phone', 'desktop'],
    ),
    sittings: {
      count: durations.length,
      medianMinutes: med == null ? null : Math.round(med * 10) / 10,
    },
    unrated,
  };
}

function planning(events: DashEvent[], named: Named): DashView['planning'] {
  const puts = new Map<string, DashEvent>();
  for (const e of events) if (e.name === 'dish_put_on_day' && e.actionId) puts.set(e.actionId, e);

  const added = named('cook_added');
  const sources: string[] = [];
  const suggested: string[] = [];
  const lead: string[] = [];
  for (const e of added) {
    const put = e.actionId ? puts.get(e.actionId) : undefined;
    const control = str(put?.detail.control);
    if (!put || !control) sources.push(`not_reported:${e.screen ?? 'none'}`);
    else if (control === 'ideas_card') sources.push(`ideas_card:${str(put.detail.shelf) ?? '?'}`);
    else sources.push(control);
    const why = str(put?.detail.suggested);
    if (why) suggested.push(why);
    if (e.planDtLocal) lead.push(leadBucket(daysBetween(e.eventDtLocal, e.planDtLocal)));
  }

  return {
    added: added.length,
    sources: tally(sources, ['box_add', 'box_drag', 'search_result', 'new_dish']),
    suggested: tally(suggested, ['never', 'shares', 'rested']),
    lead: tally(lead, ['past', '0', '1-2', '3-6', '7+']),
    changes: {
      added: added.length,
      moved: named('cook_moved').length,
      reordered: named('cook_reordered').length,
      removed: named('cook_removed').length,
    },
    layout: tally(
      added.map((e) => e.layout ?? 'none'),
      ['phone', 'desktop'],
    ),
  };
}

function recipes(named: Named): DashView['recipes'] {
  const created = named('dish_created').map((e) => {
    // Recorded until Discover was removed (design section 5, 2026-12-22).
    if (e.detail.fromDiscover === true) return 'discover';
    if (e.detail.hasLink === true) return e.detail.hasRecipe === true ? 'link_recipe' : 'link_only';
    return 'no_link';
  });
  const withLink = named('screen_opened').filter(
    (e) => e.screen === FORM_SCREEN && e.detail.withLink === true,
  );
  const bookmarkOpens = withLink.filter((e) => e.detail.fromPage === true).length;
  const shareSheetOpens = withLink.length - bookmarkOpens;

  const hosts = new Map<
    string,
    { host: string; total: number; recipe: number; name: number; nothing: number }
  >();
  const all = { total: 0, recipe: 0, name: 0, nothing: 0 };
  for (const e of named('link_preview')) {
    const host = str(e.detail.host) ?? '?';
    const result = str(e.detail.result);
    const h = hosts.get(host) ?? { host, total: 0, recipe: 0, name: 0, nothing: 0 };
    h.total++;
    all.total++;
    if (result === 'recipe' || result === 'name' || result === 'nothing') {
      h[result]++;
      all[result]++;
    }
    hosts.set(host, h);
  }

  return {
    created: tally(created, ['discover', 'link_recipe', 'link_only', 'no_link']),
    shareSheetOpens,
    bookmarkOpens,
    previews: all,
    byHost: [...hosts.values()].sort((a, b) => b.total - a.total || (a.host < b.host ? -1 : 1)),
  };
}

function friction(named: Named): DashView['friction'] {
  const refused = new Map<string, { method: string; route: string; code: string; count: number }>();
  for (const e of named('change_refused')) {
    const method = str(e.detail.method) ?? '?';
    const route = str(e.detail.route) ?? '?';
    const code = str(e.detail.code) ?? '?';
    const key = `${method} ${route} ${code}`;
    const r = refused.get(key) ?? { method, route, code, count: 0 };
    r.count++;
    refused.set(key, r);
  }

  const searches = new Map<string, { screen: string; total: number; empty: number }>();
  for (const e of named('dishes_searched')) {
    const screen = e.screen ?? 'none';
    const s = searches.get(screen) ?? { screen, total: 0, empty: 0 };
    s.total++;
    if (e.detail.found === 0) s.empty++;
    searches.set(screen, s);
  }

  const presses = named('cook_pressed');
  return {
    refused: [...refused.values()].sort((a, b) => b.count - a.count),
    searches: [...searches.values()].sort((a, b) => b.total - a.total),
    cookPresses: {
      total: presses.length,
      short: presses.filter(
        (e) =>
          typeof e.detail.opened === 'number' &&
          typeof e.detail.recipes === 'number' &&
          e.detail.opened < e.detail.recipes,
      ).length,
    },
  };
}
