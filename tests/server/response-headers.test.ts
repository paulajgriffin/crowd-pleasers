/**
 * Response headers (design section 9): every response says how a browser may
 * use it. The values here are the design doc's table.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../../src/server/app';
import { createTestServer, testJpeg, type TestServer } from '../helpers/server';

const EXPECTED: Record<string, string> = {
  'content-security-policy':
    "default-src 'self'; img-src 'self' data: blob: https: http:; " +
    "style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; " +
    "form-action 'self'; frame-ancestors 'none'",
  'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'strict-transport-security': 'max-age=15552000',
};

let t: TestServer;
let clientDir: string | undefined;
afterEach(() => {
  t?.cleanup();
  if (clientDir) rmSync(clientDir, { recursive: true, force: true });
  clientDir = undefined;
});

/** The app as production builds it, over a small stand-in for dist/client. */
async function production() {
  t = await createTestServer({ seed: true });
  clientDir = mkdtempSync(join(tmpdir(), 'crowd-pleasers-client-'));
  writeFileSync(join(clientDir, 'index.html'), '<!doctype html><div id="root"></div>');
  return createApp({ db: t.db, photos: t.photos, clock: () => t.clock.now, clientDir });
}

function expectHeaders(res: Response, what: string) {
  for (const [name, value] of Object.entries(EXPECTED)) {
    expect([what, name, res.headers.get(name)]).toEqual([what, name, value]);
  }
}

describe('response headers', () => {
  it('are on the app shell, the API, photos and the calendar feed', async () => {
    const app = await production();
    const photoId = 'ph-headers';
    await t.photos.save(photoId, await testJpeg());
    const feed = (await (await app.request('/api/calendar', { method: 'POST' })).json()) as {
      path: string;
    };

    for (const [path, status] of [
      ['/', 200],
      ['/dishes/d-anything', 200],
      ['/api/bootstrap', 200],
      [`/photos/${photoId}.jpg`, 200],
      [feed.path, 200],
    ] as const) {
      const res = await app.request(path);
      expect([path, res.status]).toEqual([path, status]);
      expectHeaders(res, path);
    }
  });

  it('are on refusals and errors too', async () => {
    const app = await production();
    const refusals: [string, RequestInit, number][] = [
      ['/api/nope', {}, 404],
      ['/photos/nope.jpg', {}, 404],
      ['/calendar/nope.ics', {}, 404],
      ['/assets/nope.js', {}, 404],
      ['/api/people', { method: 'POST', body: 'not json' }, 400],
      [
        '/api/people',
        { method: 'POST', body: '{}', headers: { 'sec-fetch-site': 'cross-site' } },
        403,
      ],
    ];
    for (const [path, init, status] of refusals) {
      const res = await app.request(path, init);
      expect([path, res.status]).toEqual([path, status]);
      expectHeaders(res, path);
    }
  });

  it('leave a response’s own headers alone', async () => {
    const app = await production();
    const photoId = 'ph-cache';
    await t.photos.save(photoId, await testJpeg());
    const res = await app.request(`/photos/${photoId}-thumb.jpg`);
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(res.headers.get('content-type')).toBe('image/jpeg');
  });

  it('send only the headers the design doc lists', async () => {
    const app = await production();
    const res = await app.request('/');
    for (const name of [
      'x-powered-by',
      'x-xss-protection',
      'x-download-options',
      'x-dns-prefetch-control',
      'x-permitted-cross-domain-policies',
      'origin-agent-cluster',
      'cross-origin-embedder-policy',
      'permissions-policy',
    ]) {
      expect([name, res.headers.get(name)]).toEqual([name, null]);
    }
  });
});
