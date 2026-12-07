/**
 * A time limit on reading what the server fetched (design section 9, Link
 * preview). Pages, feeds and robots.txt files are read with patterns, and text
 * built for it can make a pattern take hours. The server does one thing at a
 * time, so that would stop the whole app; `safeFetch`'s own timeout ends when
 * the body has arrived and does not cover the reading.
 *
 * `timeLimited` runs a synchronous function and stops it when the time is up.
 * Node can stop running code (a pattern match included) only when it was
 * started through `node:vm` with a timeout, which is all the `vm` here is for:
 * the function is the caller's own and runs with everything it can normally
 * reach. Only pure reading belongs in it, since it may stop at any point.
 */
import vm from 'node:vm';
import { FetchRefused } from './fetch-guard';

/** Far more than any real page needs: 2 MB of ordinary HTML reads in milliseconds. */
export const READ_LIMIT_MS = 2_000;

const call = new vm.Script('run()');
const sandbox = vm.createContext({ run: null as (() => unknown) | null });

/** Run `read`; throw `FetchRefused('timeout')` if it takes longer than `ms`. */
export function timeLimited<T>(read: () => T, ms: number = READ_LIMIT_MS): T {
  sandbox.run = read;
  try {
    return call.runInContext(sandbox, { timeout: ms }) as T;
  } catch (e) {
    if ((e as { code?: string } | null)?.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') {
      throw new FetchRefused('timeout', 'Reading what was fetched took too long');
    }
    throw e;
  } finally {
    sandbox.run = null;
  }
}
