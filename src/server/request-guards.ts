/**
 * Requests the server refuses before any route sees them (design section 9,
 * "Requests the server refuses"). Cloudflare Access is the only gate, so these
 * are not left to Cloudflare alone.
 */
import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { errorResponse } from './errors';
import { MAX_UPLOAD_REQUEST_BYTES } from './photos';

/**
 * Does a request target, as it was sent, have a `.` or `..` path segment?
 * Plain or percent-encoded, with `\` read as `/` and tabs and line breaks
 * dropped, the way the URL parser reads them before it resolves the segments.
 */
export function hasDotSegment(sent: string): boolean {
  const path = sent
    .split(/[?#]/, 1)[0]!
    .replace(/[\t\n\r]/g, '')
    .replace(/\\/g, '/');
  return path.split('/').some((segment) => /^(?:\.|%2e){1,2}$/i.test(segment));
}

/**
 * Refuse a path with dot segments. The server reads `/calendar/../api/people`
 * as `/api/people`, and `/calendar/` is the one path Access lets anyone
 * through, so such a path must never be answered.
 *
 * The path as sent comes from the Node request (`c.env.incoming`); a request
 * made in-process (the tests' `app.request`) has none and is already resolved.
 */
export const refuseDotSegments: MiddlewareHandler = async (c, next) => {
  const sent = (c.env as { incoming?: { url?: string } } | undefined)?.incoming?.url;
  if (sent !== undefined && hasDotSegment(sent)) return c.text('Bad request', 400);
  await next();
};

const READS = /^(GET|HEAD|OPTIONS)$/;

/**
 * Refuse a change that another website made a browser send. A browser says
 * where a request comes from: `Sec-Fetch-Site`, or `Origin` where it sends no
 * `Sec-Fetch-Site` (plain http on the home network). A request with neither is
 * not from a web page.
 */
export const sameOriginWrites: MiddlewareHandler = async (c, next) => {
  if (!READS.test(c.req.method)) {
    const site = c.req.header('sec-fetch-site');
    const origin = c.req.header('origin');
    let ours = true;
    if (site !== undefined) {
      ours = site === 'same-origin';
    } else if (origin !== undefined) {
      // Hosts only: behind the tunnel the app is https and this server http.
      const host = c.req.header('host') ?? new URL(c.req.url).host;
      ours = URL.canParse(origin) && new URL(origin).host === host;
    }
    if (!ours) {
      return c.json(
        { error: { code: 'forbidden', message: 'That request did not come from the app.' } },
        403,
      );
    }
  }
  await next();
};

/** The most a JSON body can be: the size of the largest recipe page the server reads. */
export const MAX_JSON_BYTES = 2 * 1024 * 1024;
/** The photo upload routes: `/dishes/:id/photo` and `/cooks/:id/photos`. */
const UPLOAD_PATH = /\/photos?$/;

const jsonLimit = bodyLimit({
  maxSize: MAX_JSON_BYTES,
  onError: (c) => errorResponse(c, 'invalid', 'That is too much to send at once.'),
});
const uploadLimit = bodyLimit({
  maxSize: MAX_UPLOAD_REQUEST_BYTES,
  onError: (c) => errorResponse(c, 'invalid', 'That photo is too large (15 MB at most).'),
});

/**
 * Refuse a body that is too large, before a route reads it into memory. A
 * body that does not say how long it is is counted as it arrives.
 */
export const bodySizeLimit: MiddlewareHandler = (c, next) =>
  (UPLOAD_PATH.test(c.req.path) ? uploadLimit : jsonLimit)(c, next);
