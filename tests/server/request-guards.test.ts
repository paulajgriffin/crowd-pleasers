/**
 * Requests the server refuses (design section 9): paths with dot segments,
 * changes sent from other sites, and bodies that are too large.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { serve, type ServerType } from '@hono/node-server';
import { afterEach, describe, expect, it } from 'vitest';
import { MAX_UPLOAD_REQUEST_BYTES } from '../../src/server/photos';
import { hasDotSegment, MAX_JSON_BYTES } from '../../src/server/request-guards';
import { ErrorBody } from '../../src/shared/types';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
let server: ServerType | undefined;
afterEach(() => {
  server?.close();
  server = undefined;
  t?.cleanup();
});

describe('hasDotSegment', () => {
  it.each([
    '/calendar/../api/people',
    '/calendar/./x.ics',
    '/calendar/%2e%2e/api/people',
    '/calendar/%2E%2E/api/people',
    '/calendar/.%2e/api/people',
    '/calendar/%2e./api/people',
    '/calendar/%2e/x.ics',
    '/calendar/..',
    '/calendar/..?x=1',
    '/calendar/..\\api/people',
    '/calendar/.\t./api/people',
    'http://meals.example/calendar/../api/people',
  ])('finds one in %s', (sent) => {
    expect(hasDotSegment(sent)).toBe(true);
  });

  it.each([
    '/',
    '/api/people',
    '/calendar/abc.ics',
    '/photos/3f2a-thumb.jpg',
    '/assets/index-B1x..2.js',
    '/.well-known/x',
    '/dishes/...',
    '/api/dishes?q=..',
    '/api/dishes?q=a/../b',
    '/calendar/..%2fapi/people',
  ])('finds none in %s', (sent) => {
    expect(hasDotSegment(sent)).toBe(false);
  });
});

/** One request to a real listener, with the path sent exactly as given. */
async function sendAsIs(path: string): Promise<{ status: number; body: string }> {
  if (!server) {
    server = serve({ fetch: t.app.fetch, port: 0, hostname: '127.0.0.1' });
    await new Promise((resolve) => server!.once('listening', resolve));
  }
  const { port } = server.address() as AddressInfo;
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method: 'GET', path }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('paths with dot segments', () => {
  it('are refused, so nothing under /calendar/ can name another address', async () => {
    t = await createTestServer({ seed: true });
    for (const path of [
      '/calendar/../api/bootstrap',
      '/calendar/%2e%2e/api/bootstrap',
      '/calendar/%2E%2E/api/people',
      '/calendar/.%2e/api/bootstrap',
      '/calendar/%2e%2e/photos/x.jpg',
      '/api/./bootstrap',
    ]) {
      const res = await sendAsIs(path);
      expect([path, res.status]).toEqual([path, 400]);
      expect(res.body).not.toContain('household');
    }
  });

  it('leave ordinary addresses alone', async () => {
    t = await createTestServer({ seed: true });
    expect((await sendAsIs('/api/bootstrap')).status).toBe(200);
    expect((await sendAsIs('/api/dishes?q=..')).status).toBe(200);
    // Not the feed's token: "not found", as before.
    expect((await sendAsIs('/calendar/nope.ics')).status).toBe(404);
    expect((await sendAsIs('/calendar/..%2fapi/bootstrap')).status).toBe(404);
  });
});

describe('changes from other sites', () => {
  const APP = 'http://meals.test';
  const addPerson = (headers: Record<string, string>, contentType = 'application/json') =>
    t.app.request(`${APP}/api/people`, {
      method: 'POST',
      headers: { 'content-type': contentType, ...headers },
      body: JSON.stringify({ name: 'Mallory' }),
    });
  const names = async () =>
    ((await t.api<{ name: string }[]>('GET', '/people')).body ?? []).map((p) => p.name);

  it('refuses a change another site made the browser send', async () => {
    t = await createTestServer();
    const sent: Record<string, string>[] = [
      { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' },
      { 'sec-fetch-site': 'same-site', origin: 'https://other.meals.test' },
      // Says cross-site: an Origin that matches does not outweigh it.
      { 'sec-fetch-site': 'cross-site', origin: APP },
      { origin: 'https://evil.example' },
      { origin: 'null' },
    ];
    for (const headers of sent) {
      // The way a form on another site can send JSON without asking first.
      const res = await addPerson(headers, 'text/plain');
      expect([headers, res.status]).toEqual([headers, 403]);
      expect(await res.json()).toMatchObject({ error: { code: 'forbidden' } });
    }
    expect(await names()).toEqual([]);
  });

  it('refuses it whatever the content type and method', async () => {
    t = await createTestServer();
    const p = t.make.person({ name: 'Penny' });
    const cross = { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' };
    expect((await addPerson(cross)).status).toBe(403);
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array([1])]), 'x.jpg');
    for (const [method, path, body] of [
      ['DELETE', `/api/people/${p.id}`, undefined],
      ['PATCH', `/api/people/${p.id}`, '{"name":"X"}'],
      ['POST', '/api/calendar', undefined],
      ['PUT', '/api/dishes/none/photo', form],
    ] as const) {
      const res = await t.app.request(`${APP}${path}`, { method, headers: cross, body });
      expect([method, path, res.status]).toEqual([method, path, 403]);
    }
    expect(await names()).toEqual(['Penny']);
  });

  it('accepts changes from the app’s own pages', async () => {
    t = await createTestServer();
    // A browser on https, or on localhost.
    expect((await addPerson({ 'sec-fetch-site': 'same-origin', origin: APP })).status).toBe(201);
    // Plain http on the home network: no Sec-Fetch-Site, so the Origin's host decides.
    expect((await addPerson({ origin: APP })).status).toBe(201);
    // Behind the tunnel the app is https while this server is http.
    expect((await addPerson({ origin: 'https://meals.test' })).status).toBe(201);
    expect(await names()).toEqual(['Mallory', 'Mallory', 'Mallory']);
  });

  it('accepts a request that names no site: not a web page', async () => {
    t = await createTestServer();
    expect((await addPerson({})).status).toBe(201);
  });

  it('lets any site’s page read nothing new: reads are not refused here', async () => {
    t = await createTestServer();
    const res = await t.app.request(`${APP}/api/people`, {
      headers: { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' },
    });
    expect(res.status).toBe(200);
  });
});

describe('bodies that are too large', () => {
  const tooMuch = { code: 'invalid', message: 'That is too much to send at once.' };
  const tooLargePhoto = { code: 'invalid', message: 'That photo is too large (15 MB at most).' };
  const error = async (res: Response) => ErrorBody.parse(await res.json()).error;
  /** A body that arrives in pieces, without saying how long it is. */
  const inPieces = (bytes: number) => {
    const piece = new Uint8Array(64 * 1024).fill(0x20);
    let left = bytes;
    return new ReadableStream<Uint8Array>({
      pull(controller) {
        if (left <= 0) return controller.close();
        controller.enqueue(piece.subarray(0, Math.min(piece.length, left)));
        left -= piece.length;
      },
    });
  };
  const send = (path: string, method: string, init: RequestInit) =>
    t.app.request(`/api${path}`, { method, ...init, duplex: 'half' } as RequestInit);

  it('refuses a JSON body that says it is over 2 MB, without reading it', async () => {
    t = await createTestServer();
    const res = await send('/people', 'POST', {
      headers: { 'content-type': 'application/json', 'content-length': `${MAX_JSON_BYTES + 1}` },
      body: '{"name":"Mallory"}',
    });
    expect(res.status).toBe(400);
    expect(await error(res)).toEqual(tooMuch);
    expect((await t.api<unknown[]>('GET', '/people')).body).toEqual([]);
  });

  it('refuses one that does not say how long it is, once it is over', async () => {
    t = await createTestServer();
    const res = await send('/people', 'POST', {
      headers: { 'content-type': 'application/json' },
      body: inPieces(MAX_JSON_BYTES + 1),
    });
    expect(res.status).toBe(400);
    expect(await error(res)).toEqual(tooMuch);
  });

  it('refuses it on every changing route, the link preview included', async () => {
    t = await createTestServer();
    const p = t.make.person({ name: 'Penny' });
    for (const [method, path] of [
      ['POST', '/link-preview'],
      ['POST', '/dishes'],
      ['PATCH', `/people/${p.id}`],
      ['PUT', '/days/2026-11-10/note'],
      ['POST', '/no-such-route'],
    ] as const) {
      const res = await send(path, method, { body: inPieces(MAX_JSON_BYTES + 1) });
      expect([method, path, res.status]).toEqual([method, path, 400]);
      expect(await error(res)).toEqual(tooMuch);
    }
  });

  it('accepts a JSON body up to the limit', async () => {
    t = await createTestServer();
    const name = 'Mallory';
    const body = JSON.stringify({ name }).padEnd(MAX_JSON_BYTES, ' ');
    const res = await send('/people', 'POST', {
      headers: { 'content-type': 'application/json' },
      body,
    });
    expect(res.status).toBe(201);
    expect(((await t.api<{ name: string }[]>('GET', '/people')).body ?? [])[0]?.name).toBe(name);
  });

  it('lets a photo upload be larger, up to its own limit', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'Soup' });
    // Over the JSON limit and under the photo's: read, then refused as not a photo.
    const read = await send(`/dishes/${d.id}/photo`, 'PUT', {
      headers: { 'content-type': 'multipart/form-data; boundary=x' },
      body: inPieces(MAX_JSON_BYTES + 1),
    });
    expect(read.status).toBe(400);
    expect((await error(read)).message).not.toBe(tooMuch.message);

    for (const [method, path] of [
      ['PUT', `/dishes/${d.id}/photo`],
      ['POST', '/cooks/c-none/photos'],
    ] as const) {
      const res = await send(path, method, {
        headers: { 'content-type': 'multipart/form-data; boundary=x' },
        body: inPieces(MAX_UPLOAD_REQUEST_BYTES + 1),
      });
      expect([path, res.status]).toEqual([path, 400]);
      expect(await error(res)).toEqual(tooLargePhoto);
    }
  });
});
