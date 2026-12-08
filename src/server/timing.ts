/**
 * Request timing (design section 9, Request timing): how long the server
 * takes, said in its own output and on its own responses, never in the database.
 *
 * - `requestTiming` puts a `Server-Timing` header on every response and writes
 *   a line for a request that was slow.
 * - `watchForHoldUps` writes a line when the server could not turn to anything
 *   for a while. It does one thing at a time, so a long job makes every request
 *   wait, and that wait is in no request's own time.
 */
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import type { MiddlewareHandler } from 'hono';

/** A request this slow gets a line; `SLOW_REQUEST_MS` changes it (config.ts). */
export const SLOW_REQUEST_MS = 300;
/** The server held up this long gets a line. */
export const HELD_UP_MS = 250;
/** How often the server looks at whether it was held up. */
const HELD_UP_CHECK_MS = 10_000;

export interface RequestTimingOptions {
  /** A request taking this many milliseconds or more is written down. */
  slowMs?: number;
  /** Where the lines go: the server's output. */
  log?: (line: string) => void;
  /** Milliseconds from a timer that only goes forward; tests pass their own. */
  now?: () => number;
}

/**
 * The path as a line may show it: never a query string (a search's words are
 * typed text), and never the calendar feed's token.
 */
export function pathForLog(path: string): string {
  const bare = path.split('?')[0] ?? path;
  return bare.startsWith('/calendar/') ? '/calendar/…' : bare;
}

export function requestTiming({
  slowMs = SLOW_REQUEST_MS,
  log = (line) => console.log(line),
  now = () => performance.now(),
}: RequestTimingOptions = {}): MiddlewareHandler {
  return async (c, next) => {
    const start = now();
    await next();
    const ms = Math.max(0, now() - start);
    c.header('Server-Timing', `app;dur=${ms.toFixed(1)}`);
    if (ms >= slowMs) {
      try {
        log(
          `Slow: ${c.req.method} ${pathForLog(c.req.path)} ${Math.round(ms)}ms (${c.res.status})`,
        );
      } catch {
        // Timing never gets in the way of an answer.
      }
    }
  };
}

/**
 * Say so whenever the server was held up for `heldUpMs` or more since the last
 * look. Returns a function that stops watching.
 */
export function watchForHoldUps({
  heldUpMs = HELD_UP_MS,
  everyMs = HELD_UP_CHECK_MS,
  log = (line: string) => console.log(line),
}: { heldUpMs?: number; everyMs?: number; log?: (line: string) => void } = {}): () => void {
  const delay = monitorEventLoopDelay({ resolution: 20 });
  delay.enable();
  const timer = setInterval(() => {
    // The longest the loop went without turning, in nanoseconds.
    const worst = delay.max / 1e6;
    delay.reset();
    if (worst >= heldUpMs) log(`Held up for ${Math.round(worst)}ms`);
  }, everyMs);
  timer.unref();
  return () => {
    clearInterval(timer);
    delay.disable();
  };
}
