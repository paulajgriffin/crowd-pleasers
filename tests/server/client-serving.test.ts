/**
 * Production serving (app.ts, design section 9): one server hands out the
 * built client, with long caching for hashed assets and the app shell for
 * every client route, while /api and /photos keep their own answers.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ErrorBody } from '../../src/shared/types';
import { createApp } from '../../src/server/app';
import { createTestServer, testJpeg, type TestServer } from '../helpers/server';

const SHELL = '<!doctype html><title>Crowd Pleasers</title><div id="root"></div>';
const SCRIPT = 'console.log("app");';

let t: TestServer;
let clientDir: string;
afterEach(() => {
  t?.cleanup();
  rmSync(clientDir, { recursive: true, force: true });
});

/** The app as production builds it, over a small stand-in for dist/client. */
async function production() {
  t = await createTestServer();
  clientDir = mkdtempSync(join(tmpdir(), 'crowd-pleasers-client-'));
  writeFileSync(join(clientDir, 'index.html'), SHELL);
  mkdirSync(join(clientDir, 'assets'));
  writeFileSync(join(clientDir, 'assets', 'index-abc123.js'), SCRIPT);
  writeFileSync(join(clientDir, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  return createApp({ db: t.db, photos: t.photos, clock: () => t.clock.now, clientDir });
}

describe('serving the built client', () => {
  it('serves the app shell at /', async () => {
    const app = await production();
    const res = await app.request('/');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toBe(SHELL);
  });

  it('serves the app shell for client routes, so a reload or shared link opens the page', async () => {
    const app = await production();
    for (const path of ['/dishes/d-soup', '/days/2026-11-10/rate', '/household', '/groceries']) {
      const res = await app.request(path);
      expect(res.status, path).toBe(200);
      expect(await res.text(), path).toBe(SHELL);
    }
  });

  it('does not cache the app shell for good, so a new build reaches people', async () => {
    const app = await production();
    for (const path of ['/', '/dishes/d-soup']) {
      const res = await app.request(path);
      expect(res.headers.get('cache-control') ?? '', path).not.toContain('immutable');
    }
  });

  it('serves hashed assets with long caching', async () => {
    const app = await production();
    const res = await app.request('/assets/index-abc123.js');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(await res.text()).toBe(SCRIPT);
  });

  it('a missing asset is a 404, not the shell cached for a year', async () => {
    const app = await production();
    for (const path of ['/assets/index-old999.js', '/assets/nested/missing.css']) {
      const res = await app.request(path);
      expect(res.status, path).toBe(404);
      expect(res.headers.get('cache-control') ?? '', path).not.toContain('immutable');
      expect(await res.text(), path).not.toBe(SHELL);
    }
  });

  it('serves other files at the top of the build as they are', async () => {
    const app = await production();
    const res = await app.request('/favicon.svg');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/svg+xml');
  });

  it('leaves /api to the API: unknown API routes are JSON 404s, not the shell', async () => {
    const app = await production();
    const ok = await app.request('/api/bootstrap');
    expect(ok.status).toBe(200);
    const missing = await app.request('/api/nope');
    expect(missing.status).toBe(404);
    expect(ErrorBody.parse(await missing.json()).error.code).toBe('not_found');
  });

  it('leaves /photos to the photo store: a missing photo is a 404, not the shell', async () => {
    const app = await production();
    await t.photos.save('served', await testJpeg());
    expect((await app.request('/photos/served.jpg')).headers.get('content-type')).toBe(
      'image/jpeg',
    );
    const missing = await app.request('/photos/missing.jpg');
    expect(missing.status).toBe(404);
    expect(await missing.text()).not.toBe(SHELL);
  });

  it('without a built client (development) there is no shell', async () => {
    t = await createTestServer();
    clientDir = mkdtempSync(join(tmpdir(), 'crowd-pleasers-client-'));
    const app = createApp({ db: t.db, photos: t.photos, clientDir }); // no index.html in it
    expect((await app.request('/')).status).toBe(404);
  });
});
