/**
 * Request timing (design section 9): a `Server-Timing` header on every
 * response, and a line in the server's output for a slow request, which never
 * has a query string or the calendar feed's token.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { slowRequestMsFrom } from '../../src/server/config';
import { pathForLog, SLOW_REQUEST_MS } from '../../src/server/timing';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

/** A timer that goes forward by `step` milliseconds each time it is read. */
function steppingTimer(step: number) {
  let at = 0;
  return () => (at += step);
}

async function serverTaking(ms: number, slowMs?: number) {
  const lines: string[] = [];
  // Read twice for each request (before and after), so each takes `ms`.
  t = await createTestServer({
    timing: { now: steppingTimer(ms), log: (line) => lines.push(line), slowMs },
  });
  return lines;
}

describe('the Server-Timing header', () => {
  it('is on an API answer, with the time the server took', async () => {
    await serverTaking(12.34);
    const res = await t.app.request('/api/bootstrap');
    expect(res.status).toBe(200);
    expect(res.headers.get('server-timing')).toBe('app;dur=12.3');
  });

  it('is on a refusal and on an address the server does not have', async () => {
    await serverTaking(5);
    const refused = await t.app.request('/api/dishes/no-such-dish');
    expect(refused.status).toBe(404);
    expect(refused.headers.get('server-timing')).toBe('app;dur=5.0');
    const missing = await t.app.request('/photos/nothing.jpg');
    expect(missing.status).toBe(404);
    expect(missing.headers.get('server-timing')).toBe('app;dur=5.0');
  });

  it('is there with the real timer too', async () => {
    t = await createTestServer();
    const res = await t.app.request('/api/bootstrap');
    expect(res.headers.get('server-timing')).toMatch(/^app;dur=\d+\.\d$/);
  });
});

describe('the line for a slow request', () => {
  it('is written at 300 ms, with the method, path, time and status', async () => {
    const lines = await serverTaking(SLOW_REQUEST_MS);
    await t.app.request('/api/bootstrap');
    expect(lines).toEqual(['Slow: GET /api/bootstrap 300ms (200)']);
  });

  it('is not written for a request under 300 ms', async () => {
    const lines = await serverTaking(SLOW_REQUEST_MS - 1);
    await t.app.request('/api/bootstrap');
    await t.app.request('/api/dishes');
    expect(lines).toEqual([]);
  });

  it('follows the threshold it is given', async () => {
    const lines = await serverTaking(40, 25);
    await t.app.request('/api/people');
    expect(lines).toEqual(['Slow: GET /api/people 40ms (200)']);
  });

  it('leaves out the query string, so a search is not written down', async () => {
    const lines = await serverTaking(900);
    await t.app.request('/api/dishes?q=grandmas+secret+soup');
    expect(lines).toEqual(['Slow: GET /api/dishes 900ms (200)']);
  });

  it("leaves out the calendar feed's token", async () => {
    const lines = await serverTaking(900);
    const made = await t.api<{ path: string }>('POST', '/calendar');
    const path = made.body.path;
    lines.length = 0;
    const feed = await t.app.request(path);
    expect(feed.status).toBe(200);
    expect(lines).toEqual(['Slow: GET /calendar/… 900ms (200)']);
    expect(lines.join('')).not.toContain(path.slice('/calendar/'.length, -'.ics'.length));
  });

  it('says what a refused change was answered with', async () => {
    const lines = await serverTaking(450);
    await t.api('PATCH', '/dishes/no-such-dish', { name: 'Soup' });
    expect(lines).toEqual(['Slow: PATCH /api/dishes/no-such-dish 450ms (404)']);
  });

  it('does not lose the answer when the log fails', async () => {
    t = await createTestServer({
      timing: {
        now: steppingTimer(999),
        log: () => {
          throw new Error('no output');
        },
      },
    });
    const res = await t.app.request('/api/bootstrap');
    expect(res.status).toBe(200);
  });
});

describe('pathForLog', () => {
  it('drops a query string and hides a calendar token', () => {
    expect(pathForLog('/api/dishes?q=soup')).toBe('/api/dishes');
    expect(pathForLog('/calendar/abc123.ics')).toBe('/calendar/…');
    expect(pathForLog('/dishes/d-1')).toBe('/dishes/d-1');
  });
});

describe('SLOW_REQUEST_MS', () => {
  it('is 300 unless it is set to a number that is not negative', () => {
    expect(slowRequestMsFrom(undefined)).toBe(300);
    expect(slowRequestMsFrom('')).toBe(300);
    expect(slowRequestMsFrom('soon')).toBe(300);
    expect(slowRequestMsFrom('-5')).toBe(300);
    expect(slowRequestMsFrom('1000')).toBe(1000);
    expect(slowRequestMsFrom('0')).toBe(0);
  });
});
