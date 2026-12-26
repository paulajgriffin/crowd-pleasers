import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { addDays } from '../../src/shared/dates';
import { buildFixtures } from '../../src/shared/fixtures';
import { Bootstrap, ErrorBody } from '../../src/shared/types';
import { createViews, serverPhotoUrls } from '../../src/shared/views';
import { viewsFor } from '../../src/server/db/rows';
import { ensureHousehold } from '../../src/server/household';
import { createPhotoStore, MAX_UPLOAD_BYTES } from '../../src/server/photos';
import { createTestServer, testJpeg, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

describe('first run and bootstrap', () => {
  it('creates one household on first run and reuses it after', async () => {
    t = await createTestServer();
    expect(t.household.name).toBe('Test household');
    const again = ensureHousehold(t.db, { name: 'Other', timezone: 'Europe/London' });
    expect(again).toEqual(t.household);
  });

  it('returns the household, today and people in household order', async () => {
    t = await createTestServer();
    t.make.person({ name: 'Penny', createdAt: '2026-01-01T00:00:00.000Z' });
    t.make.person({ name: 'Theo', createdAt: '2026-01-02T00:00:00.000Z' });
    const res = await t.api('GET', '/bootstrap');
    expect(res.status).toBe(200);
    const body = Bootstrap.parse(res.body);
    expect(body.today).toBe('2026-11-10');
    expect(body.people.map((p) => p.name)).toEqual(['Penny', 'Theo']);
  });

  it('today is the household date and changes at local midnight', async () => {
    t = await createTestServer({ timezone: 'America/Los_Angeles' });
    t.clock.now = new Date('2026-11-11T07:59:00Z'); // 11:59pm Nov 10 in LA
    expect(Bootstrap.parse((await t.api('GET', '/bootstrap')).body).today).toBe('2026-11-10');
    t.clock.now = new Date('2026-11-11T08:00:30Z'); // just after midnight
    expect(Bootstrap.parse((await t.api('GET', '/bootstrap')).body).today).toBe('2026-11-11');
  });
});

describe('API shape', () => {
  it('unknown routes 404 in the error format', async () => {
    t = await createTestServer();
    const missing = await t.api('GET', '/nothing-here');
    expect(missing.status).toBe(404);
    expect(ErrorBody.parse(missing.body).error.code).toBe('not_found');
  });
});

describe('database constraints (design section 5)', () => {
  it('dish names are unique per household, ignoring case and surrounding spaces', async () => {
    t = await createTestServer();
    t.make.dish({ name: 'Ravioli' });
    expect(() => t.make.dish({ name: '  ravioli ' })).toThrow(/UNIQUE/);
  });

  it('a dish is on a day at most once', async () => {
    t = await createTestServer();
    const c = t.make.cook();
    expect(() => t.make.cook({ dishId: c.dishId, date: c.date })).toThrow(/UNIQUE/);
    expect(() => t.make.cook({ dishId: c.dishId, date: addDays(c.date, 1) })).not.toThrow();
  });

  it('feedback: one row per person per cook, stars 1 to 5', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const c = t.make.cook();
    t.make.feedback({ cookId: c.id, personId: p.id, stars: 5 });
    expect(() => t.make.feedback({ cookId: c.id, personId: p.id })).toThrow(/UNIQUE|PRIMARY/);
    const q = t.make.person();
    expect(() => t.make.feedback({ cookId: c.id, personId: q.id, stars: 6 })).toThrow(/CHECK/);
    expect(() => t.make.feedback({ cookId: c.id, personId: q.id, stars: 0 })).toThrow(/CHECK/);
  });

  it('a photo belongs to exactly one of a cook or a dish; a dish has at most one', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    await t.make.photo({ dishId: d.id }, { withFiles: false });
    await expect(t.make.photo({ dishId: d.id }, { withFiles: false })).rejects.toThrow(/UNIQUE/);
    const c = t.make.cook();
    await t.make.photo({ cookId: c.id }, { withFiles: false });
    await t.make.photo({ cookId: c.id }, { withFiles: false }); // many per cook is fine
    expect(() =>
      t.db.$client
        .prepare(
          `INSERT INTO photo (id, household_id, cook_id, dish_id, created_at) VALUES ('x', ?, ?, ?, '')`,
        )
        .run(t.household.id, c.id, d.id),
    ).toThrow(/CHECK/);
  });

  it('references must exist', async () => {
    t = await createTestServer();
    expect(() => t.make.cook({ dishId: 'no-such-dish' })).toThrow(/FOREIGN KEY/);
  });
});

describe('photo store', () => {
  it('has its directory before createPhotoStore returns, so nothing is left in flight', () => {
    const dir = mkdtempSync(join(tmpdir(), 'crowd-pleasers-photos-'));
    try {
      const store = createPhotoStore(join(dir, 'a', 'photos'));
      expect(existsSync(store.dir)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('writes a full size and a thumbnail, rotated, with metadata stripped', async () => {
    t = await createTestServer();
    // 64×48 stored with "rotate 90°" (EXIF orientation 6): upright it is 48×64.
    await t.photos.save('rot', await testJpeg(64, 48, 6));
    const full = await sharp(`${t.photos.dir}/rot.jpg`).metadata();
    expect([full.width, full.height]).toEqual([48, 64]);
    expect(full.orientation ?? 1).toBe(1);
    expect(full.exif).toBeUndefined();
    expect(await t.photoFilesExist('rot')).toBe(true);
  });

  it('shrinks large photos to 1600px and 400px on the longest edge', async () => {
    t = await createTestServer();
    await t.photos.save('big', await testJpeg(3000, 2000));
    const full = await sharp(`${t.photos.dir}/big.jpg`).metadata();
    const thumb = await sharp(`${t.photos.dir}/big-thumb.jpg`).metadata();
    expect([full.width, full.height]).toEqual([1600, 1067]);
    expect([thumb.width, thumb.height]).toEqual([400, 267]);
  });

  it('refuses files that are not images, and removes both files', async () => {
    t = await createTestServer();
    await expect(
      t.photos.save('bad', new TextEncoder().encode('not a photo')),
    ).rejects.toMatchObject({
      code: 'invalid',
    });
    await t.photos.save('gone', await testJpeg());
    await t.photos.remove('gone');
    expect(await t.photoFilesExist('gone')).toBe(false);
    await t.photos.remove('never-existed');
  });

  it('refuses a photo over 15 MB before decoding it', async () => {
    t = await createTestServer();
    const tooBig = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    await expect(t.photos.save('big', tooBig)).rejects.toMatchObject({
      code: 'invalid',
      message: 'That photo is too large (15 MB at most).',
    });
    expect(await t.photoFilesExist('big')).toBe(false);
  });

  it('refuses a photo cut off partway, and writes nothing', async () => {
    t = await createTestServer();
    const jpeg = await testJpeg(400, 300);
    // The header still reads, so this fails while decoding, not on the first look.
    const truncated = jpeg.slice(0, Math.floor(jpeg.byteLength / 2));
    await expect(t.photos.save('cut', truncated)).rejects.toMatchObject({
      code: 'invalid',
      message: 'That file is not a photo we can read.',
    });
    expect(await t.photoFilesExist('cut')).toBe(false);
  });

  it('writes and removes a site icon; removing a missing one is fine', async () => {
    t = await createTestServer();
    const png = await sharp({
      create: { width: 64, height: 64, channels: 4, background: '#c85a3c' },
    })
      .png()
      .toBuffer();
    await t.photos.saveIcon('icon-1', png);
    expect(existsSync(join(t.photos.dir, 'icon-1.png'))).toBe(true);
    await t.photos.removeIcon('icon-1');
    expect(existsSync(join(t.photos.dir, 'icon-1.png'))).toBe(false);
    await t.photos.removeIcon('never-existed');
  });

  it('serves stored photos at /photos with long caching, and nothing else', async () => {
    t = await createTestServer();
    await t.photos.save('served', await testJpeg());
    const res = await t.app.request('/photos/served-thumb.jpg');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect((await t.app.request('/photos/missing.jpg')).status).toBe(404);
    expect((await t.app.request('/photos/..%2Fapp.db')).status).toBe(404);
    expect((await t.app.request('/photos/app.db')).status).toBe(404);
  });
});

describe('seed and the shared views', () => {
  it('the seeded database produces exactly the views the fake produces', async () => {
    t = await createTestServer({ seed: true });
    const today = t.today;
    const server = viewsFor(t.db, t.household);
    const fixtures = buildFixtures(today, { timezone: t.household.timezone });
    // The seed in tests skips photo files, so compare against fixtures without photos.
    const fake = createViews(
      { ...fixtures, household: t.household, photos: [], sites: [] },
      serverPhotoUrls,
    );

    expect(server.plan(addDays(today, -14), addDays(today, 6), today)).toEqual(
      fake.plan(addDays(today, -14), addDays(today, 6), today),
    );
    expect(server.daySheet(today, today)).toEqual(fake.daySheet(today, today));
    expect(server.dishList({ sort: 'average' }, today)).toEqual(
      fake.dishList({ sort: 'average' }, today),
    );
    for (const d of fixtures.dishes) {
      expect(server.dishDetail(d.id, today)).toEqual(fake.dishDetail(d.id, today));
    }
    expect(server.bootstrap(today)).toEqual(fake.bootstrap(today));
  });
});

describe('readUpload', () => {
  it('reads the `file` field of a multipart upload and refuses anything else', async () => {
    const { Hono } = await import('hono');
    const { readUpload } = await import('../../src/server/photos');
    const { handleError } = await import('../../src/server/errors');
    const app = new Hono();
    app.onError(handleError);
    app.post('/up', async (c) => c.json({ bytes: (await readUpload(c)).byteLength }));

    const image = await testJpeg();
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(image)], { type: 'image/jpeg' }), 'p.jpg');
    const ok = await app.request('/up', { method: 'POST', body: form });
    expect(await ok.json()).toEqual({ bytes: image.byteLength });

    const empty = await app.request('/up', { method: 'POST', body: new FormData() });
    expect(empty.status).toBe(400);
    expect(ErrorBody.parse(await empty.json()).error.code).toBe('invalid');
  });

  it('refuses an upload that says it is over the limit without reading it', async () => {
    const { Hono } = await import('hono');
    const { readUpload } = await import('../../src/server/photos');
    const { handleError } = await import('../../src/server/errors');
    const app = new Hono();
    app.onError(handleError);
    app.post('/up', async (c) => c.json({ bytes: (await readUpload(c)).byteLength }));

    const res = await app.request('/up', {
      method: 'POST',
      headers: {
        'Content-Type': 'multipart/form-data; boundary=x',
        'Content-Length': String(MAX_UPLOAD_BYTES + 64 * 1024 + 1),
      },
      body: 'unread',
    });
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(await res.json()).error).toEqual({
      code: 'invalid',
      message: 'That photo is too large (15 MB at most).',
    });
  });

  it('refuses a body that is not a readable form', async () => {
    const { Hono } = await import('hono');
    const { readUpload } = await import('../../src/server/photos');
    const { handleError } = await import('../../src/server/errors');
    const app = new Hono();
    app.onError(handleError);
    app.post('/up', async (c) => c.json({ bytes: (await readUpload(c)).byteLength }));

    const res = await app.request('/up', {
      method: 'POST',
      headers: { 'Content-Type': 'multipart/form-data; boundary=x' },
      body: 'not a multipart body',
    });
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(await res.json()).error.code).toBe('invalid');
  });
});
