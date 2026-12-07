/**
 * Where a request comes from, for the usage log (design section 5, Usage log):
 * the person picked in "who are you?", the layout showing and the screen, as
 * they are now. `http/client.ts` puts them on every request as headers; the
 * app shell keeps them up to date (`app/session.tsx`, `app/usage.ts`).
 *
 * This is all the client's code has to do with who and where. The device is a
 * cookie the server sets, which scripts cannot read.
 */
import { USAGE_HEADERS, type UsageLayout } from '../../shared/types';

export interface UsageContext {
  /** The picked person's id; null before a choice. */
  person: string | null;
  /** The layout showing: the 900px switch, not the machine. */
  layout: UsageLayout | null;
  /** The matched route's pattern (`/dishes/:id`), never the address. */
  screen: string | null;
}

const current: UsageContext = { person: null, layout: null, screen: null };
let beforeChange: (() => void) | null = null;

export function usageContext(): Readonly<UsageContext> {
  return current;
}

/**
 * Change who or where the next requests come from. What the page has queued to
 * report happened under the old values, so `beforeChange` (the queue's flush)
 * runs first, while the old values still go out with it.
 */
export function setUsageContext(next: Partial<UsageContext>): void {
  const keys = Object.keys(next) as (keyof UsageContext)[];
  if (keys.every((k) => next[k] === current[k])) return;
  try {
    beforeChange?.();
  } catch {
    // The log never gets in the way.
  }
  Object.assign(current, next);
}

export function onBeforeUsageContextChange(fn: (() => void) | null): void {
  beforeChange = fn;
}

/** The headers for a request made now; `actionId` on the request that makes an action's change. */
export function usageHeaders(actionId?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (current.person) headers[USAGE_HEADERS.person] = current.person;
  if (current.layout) headers[USAGE_HEADERS.layout] = current.layout;
  if (current.screen) headers[USAGE_HEADERS.screen] = current.screen;
  if (actionId) headers[USAGE_HEADERS.action] = actionId;
  return headers;
}
