/**
 * The page's side of the usage log (design section 5, Usage log): what happens
 * on the device, which the server cannot see.
 *
 *   const { track, newActionId } = useUsage();
 *   track('groceries_ticks_cleared', {}, {});
 *
 * Events wait in a queue with the moment they happened and go out a few at a
 * time: every 10 seconds, at 20 events, when the page is hidden, and before
 * the person, layout or screen changes (so each goes out under the headers it
 * happened under). A send that fails is dropped. Nothing here ever throws,
 * holds up a screen or shows an error, and no event carries typed text: what
 * each may hold is fixed by the contract (shared/usage.ts) and checked by the
 * server.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { matchRoutes, type Location, type RouteObject } from 'react-router';
import {
  USAGE_REPORT_MAX,
  UsageId,
  type DeviceEventName,
  type ReportedEvent,
  type UsageAbout,
  type UsageDetail,
  type UsageReport,
} from '../../shared/types';
import type { Api } from '../api/types';
import { onBeforeUsageContextChange, setUsageContext } from '../api/usage-context';
import { sharedLink } from '../features/dishes/shared-link';

/** The page's build: the git commit it was made from, or `dev` (vite.config.ts). */
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

// ---------------------------------------------------------------------------
// The queue

/** Events go out this long after the first one started waiting. */
export const USAGE_SEND_EVERY_MS = 10_000;
/** Or as soon as this many are waiting. */
export const USAGE_SEND_AT = 20;

interface Waiting {
  name: DeviceEventName;
  about: UsageAbout;
  detail: object;
  actionId?: string;
  /** When it happened, by the page's timer (`performance.now()`), not the device's clock. */
  at: number;
}

export interface UsageQueueDeps {
  /** `api.usage.report`. */
  send: (batch: UsageReport) => Promise<unknown>;
  /** The page's timer, in milliseconds: `performance.now()`. */
  now: () => number;
  appVersion: string;
  /** `setTimeout` and `clearTimeout`; tests leave them out and call `flush` themselves. */
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
}

export function createUsageQueue(deps: UsageQueueDeps) {
  let waiting: Waiting[] = [];
  let timer: unknown = null;

  /** Send everything waiting, each event with how long ago it happened. */
  function flush(): void {
    if (timer !== null) deps.cancel?.(timer);
    timer = null;
    if (waiting.length === 0) return;
    const events = waiting;
    waiting = [];
    const sentAt = deps.now();
    for (let i = 0; i < events.length; i += USAGE_REPORT_MAX) {
      const batch: UsageReport = {
        appVersion: deps.appVersion,
        events: events.slice(i, i + USAGE_REPORT_MAX).map((e): ReportedEvent => ({
          name: e.name,
          agoMs: Math.max(0, Math.round(sentAt - e.at)),
          about: e.about,
          detail: e.detail as Record<string, unknown>,
          ...(e.actionId ? { actionId: e.actionId } : {}),
        })),
      };
      // A send that fails is dropped: the events are already out of the queue.
      try {
        void Promise.resolve(deps.send(batch)).catch(() => {});
      } catch {
        // As above.
      }
    }
  }

  function add(event: Omit<Waiting, 'at'> & { at?: number }): void {
    waiting.push({ ...event, at: event.at ?? deps.now() });
    if (waiting.length >= USAGE_SEND_AT) flush();
    else timer ??= deps.schedule?.(flush, USAGE_SEND_EVERY_MS) ?? null;
  }

  return { add, flush, size: () => waiting.length };
}

export type UsageQueue = ReturnType<typeof createUsageQueue>;

// ---------------------------------------------------------------------------
// The page's one queue

let queue: UsageQueue | null = null;

/** The desktop layout's width: `useIsWide()` in the kit (ui/hooks.ts, tokens.css). */
const WIDE_QUERY = '(min-width: 900px)';

/**
 * Start reporting. Called once, before the app is drawn (main.tsx), so that
 * the first request already says which layout is showing: the server gives a
 * device cookie only to a request that does.
 */
export function startUsage(api: Api): void {
  try {
    queue = createUsageQueue({
      send: (batch) => api.usage.report(batch),
      now: () => performance.now(),
      appVersion: APP_VERSION,
      schedule: (fn, ms) => window.setTimeout(fn, ms),
      cancel: (handle) => window.clearTimeout(handle as number),
    });
    setUsageContext({ layout: window.matchMedia(WIDE_QUERY).matches ? 'desktop' : 'phone' });
    onBeforeUsageContextChange(flushUsage);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushUsage();
    });
    window.addEventListener('pagehide', flushUsage);
  } catch {
    // No reporting on this page; the app is unaffected.
  }
}

/** Send what is waiting now. */
export function flushUsage(): void {
  try {
    settleScreen();
    queue?.flush();
  } catch {
    // The log never gets in the way.
  }
}

/** An id as the log keeps it, or null: so one odd value never loses the whole event. */
const idOrNull = (value: string | null | undefined): string | null =>
  value != null && UsageId.safeParse(value).success ? value : null;

function cleanAbout(about: UsageAbout): UsageAbout {
  const clean: UsageAbout = {};
  if (about.dishId != null) clean.dishId = idOrNull(about.dishId);
  if (about.cookId != null) clean.cookId = idOrNull(about.cookId);
  if (about.subjectPersonId != null) clean.subjectPersonId = idOrNull(about.subjectPersonId);
  if (about.planDate != null && /^\d{4}-\d{2}-\d{2}$/.test(about.planDate)) {
    clean.planDate = about.planDate;
  }
  return clean;
}

/**
 * Note something that happened on this page: what it was (`name`), the dish,
 * cook, day or person it was about, and its detail, which holds only what the
 * contract lists for that event (never typed text). `actionId` is given when
 * it leads to a change: the same id goes with the request that makes it.
 */
export function track<N extends DeviceEventName>(
  name: N,
  about: UsageAbout,
  detail: UsageDetail<N>,
  actionId?: string,
): void {
  try {
    queue?.add({ name, about: cleanAbout(about), detail, actionId });
  } catch {
    // The log never gets in the way.
  }
}

/** A random id for something pressed that leads to a change (design section 5, Action id). */
export function newActionId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const usage = { track, newActionId };

/** For screens: `track(name, about, detail, actionId?)` and `newActionId()`. */
export function useUsage(): typeof usage {
  return usage;
}

// ---------------------------------------------------------------------------
// A screen opened

/**
 * Screens whose "screen opened" carries what they showed, known only once
 * their data has loaded: the cards on each Ideas shelf, the grocery list's
 * lines and ticks, the dinners the Plan's Still to rate showed. Their event waits for `useScreenDetail`, dated when the
 * screen opened; if nothing comes it goes out without.
 */
const AWAITS_DETAIL = new Set(['/', '/ideas', '/groceries']);
const DETAIL_WAIT_MS = 5_000;

let opening: {
  screen: string;
  about: UsageAbout;
  detail: UsageDetail<'screen_opened'>;
  at: number;
  timer: number;
} | null = null;

function settleScreen(): void {
  if (!opening) return;
  const { about, detail, at, timer } = opening;
  opening = null;
  window.clearTimeout(timer);
  queue?.add({ name: 'screen_opened', about: cleanAbout(about), detail, at });
}

function openScreen(screen: string, about: UsageAbout, detail: UsageDetail<'screen_opened'>) {
  try {
    settleScreen();
    if (!queue) return;
    if (!AWAITS_DETAIL.has(screen)) {
      track('screen_opened', about, detail);
      return;
    }
    opening = {
      screen,
      about,
      detail,
      at: performance.now(),
      timer: window.setTimeout(settleScreen, DETAIL_WAIT_MS),
    };
  } catch {
    // The log never gets in the way.
  }
}

/**
 * For a screen in `AWAITS_DETAIL`: what it showed when it opened. Pass
 * undefined until that is known; the first value given goes with the screen's
 * "screen opened", and later ones are ignored.
 */
export function useScreenDetail(
  screen: string,
  detail: UsageDetail<'screen_opened'> | undefined,
): void {
  const given = useRef(false);
  useEffect(() => {
    if (!detail || given.current) return;
    given.current = true;
    if (opening?.screen === screen) {
      opening.detail = { ...opening.detail, ...detail };
      settleScreen();
    }
  });
}

/** How long the page must have been out of sight for coming back to count. */
const SHOWN_AGAIN_AFTER_MS = 60_000;

/** The matched route's pattern (`/dishes/:id`), never the address; `/*` when none matches. */
export function screenOf(pages: RouteObject[], location: Pick<Location, 'pathname'>) {
  const matches = matchRoutes(pages, location);
  const match = matches?.[matches.length - 1];
  const screen = !match ? '/*' : match.route.index ? '/' : `/${match.route.path ?? '*'}`;
  return { screen, params: match?.params ?? {} };
}

/** The dish, cook or day a screen shows, from its route's parameters. */
function shownOn(screen: string, params: Record<string, string | undefined>, search: string) {
  const query = new URLSearchParams(search);
  const about: UsageAbout = {};
  if (screen.startsWith('/dishes/:id')) {
    about.dishId = params.id;
    about.cookId = query.get('cook');
  } else if (screen.startsWith('/days/:date')) {
    about.planDate = params.date;
    about.cookId = query.get('cook');
  } else if (screen === '/cooks/:id') {
    about.cookId = params.id;
  }
  const detail: UsageDetail<'screen_opened'> =
    screen === '/dishes/new'
      ? {
          withLink: sharedLink(query.get('link')) !== '',
          ...(query.get('from') === 'page' ? { fromPage: true } : {}),
        }
      : {};
  return { about, detail };
}

/**
 * The app shell's reporting, used once, by Layout: it keeps the layout and the
 * screen the requests name up to date, reports a screen opened on each move
 * between routes, and reports the app shown again when the page comes back
 * after a minute or more out of sight.
 */
export function useUsageReporting(pages: RouteObject[], location: Location, wide: boolean): void {
  const { screen, params } = useMemo(() => screenOf(pages, location), [pages, location]);
  // A move to another dish or cook is a screen opened too; a change of search
  // or of the day picked on the Plan is not.
  const cook = new URLSearchParams(location.search).get('cook') ?? '';
  const key = `${location.pathname}?${cook}`;
  const reported = useRef<string | null>(null);

  // A layout effect, so the screen is named before the new screen's own
  // effects ask the server for anything.
  useLayoutEffect(() => {
    setUsageContext({ layout: wide ? 'desktop' : 'phone', screen });
    if (reported.current === key) return;
    reported.current = key;
    const { about, detail } = shownOn(screen, params, location.search);
    openScreen(screen, about, detail);
  });

  useEffect(() => {
    // By the device's clock, which keeps going while a phone sleeps; the
    // page's timer may not. It measures a gap only: no time from it is recorded.
    let hiddenAt: number | null = null;
    const onChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
      } else if (hiddenAt !== null) {
        if (Date.now() - hiddenAt >= SHOWN_AGAIN_AFTER_MS) track('app_shown', {}, {});
        hiddenAt = null;
      }
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
}

// ---------------------------------------------------------------------------
// Searches

/** A search is reported once the typing has paused this long. */
const SEARCH_PAUSE_MS = 1_500;

/**
 * Report a search for dishes, on the Plan or the Dishes list: how many were
 * found, never the words. One event for each search that was paused on, or
 * that ended (the field cleared, a result picked, the screen left) before a
 * pause. `found` is the dishes found, each with the ingredients it was found
 * by (design section 5, Search by ingredient): the event says how many had
 * any. It is undefined while the results are not known.
 */
export function useSearchReport(
  query: string,
  found: readonly { foundIn: readonly unknown[] }[] | undefined,
  about: UsageAbout = {},
): void {
  const latest = useRef<{
    query: string;
    found: number;
    byIngredient: number;
    about: UsageAbout;
  } | null>(null);
  const reported = useRef<string | null>(null);
  const report = () => {
    const search = latest.current;
    if (!search || reported.current === search.query) return;
    reported.current = search.query;
    track('dishes_searched', search.about, {
      found: search.found,
      byIngredient: search.byIngredient,
    });
  };
  const text = query.trim();
  const day = about.planDate ?? null;
  const count = found?.length;
  const byIngredient = found?.filter((d) => d.foundIn.length > 0).length;

  useEffect(() => {
    if (text === '') {
      report();
      latest.current = null;
      reported.current = null;
      return;
    }
    if (count === undefined || byIngredient === undefined) return;
    latest.current = { query: text, found: count, byIngredient, about: { planDate: day } };
    const timer = window.setTimeout(report, SEARCH_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [text, count, byIngredient, day]);
  useEffect(() => report, []);
}
