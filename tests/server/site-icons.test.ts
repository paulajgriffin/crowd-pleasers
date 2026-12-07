/**
 * Site icons (design section 5 and 9, "Site icons"): finding a site's icon,
 * reading ICO files, storing one icon per site, and dishes carrying it.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { siteKey } from '../../src/shared/rules';
import { Dish, DishDetail, DishListItem, PlanView } from '../../src/shared/types';
import { site } from '../../src/server/db/schema';
import { setFetchTransport } from '../../src/server/fetch-guard';
import {
  backfillSiteIcons,
  findSiteIcon,
  iconLinks,
  iconPng,
  ICON_SIZE,
} from '../../src/server/site-icons';
import { createTestServer, type TestServer } from '../helpers/server';

const png = (size: number, alpha = 1) =>
  sharp({
    create: { width: size, height: size, channels: 4, background: { r: 200, g: 60, b: 40, alpha } },
  })
    .png()
    .toBuffer()
    .then((b) => new Uint8Array(b));

/** An ICO file holding the given images (each a PNG, or a BMP DIB). */
function ico(images: { width: number; bpp: number; data: Uint8Array }[]): Uint8Array {
  const header = 6 + images.length * 16;
  const total = header + images.reduce((n, i) => n + i.data.byteLength, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(2, 1, true);
  view.setUint16(4, images.length, true);
  let offset = header;
  images.forEach((img, i) => {
    const e = 6 + i * 16;
    out[e] = img.width >= 256 ? 0 : img.width;
    out[e + 1] = img.width >= 256 ? 0 : img.width;
    view.setUint16(e + 4, 1, true);
    view.setUint16(e + 6, img.bpp, true);
    view.setUint32(e + 8, img.data.byteLength, true);
    view.setUint32(e + 12, offset, true);
    out.set(img.data, offset);
    offset += img.data.byteLength;
  });
  return out;
}

/**
 * A square bitmap image as stored in an ICO: a 40-byte header, bottom-up
 * pixels (BGRA or BGR), then the AND mask. `pixel(x, y)` gives [r, g, b, a];
 * alpha 0 sets the mask bit.
 */
function dib(size: number, bpp: 24 | 32, pixel: (x: number, y: number) => number[]): Uint8Array {
  const stride = Math.ceil((size * bpp) / 32) * 4;
  const maskStride = Math.ceil(size / 32) * 4;
  const out = new Uint8Array(40 + stride * size + maskStride * size);
  const view = new DataView(out.buffer);
  view.setUint32(0, 40, true);
  view.setInt32(4, size, true);
  view.setInt32(8, size * 2, true);
  view.setUint16(12, 1, true);
  view.setUint16(14, bpp, true);
  for (let y = 0; y < size; y++) {
    const row = 40 + (size - 1 - y) * stride;
    const maskRow = 40 + stride * size + (size - 1 - y) * maskStride;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x, y) as [number, number, number, number];
      const p = row + x * (bpp / 8);
      out[p] = b;
      out[p + 1] = g;
      out[p + 2] = r;
      if (bpp === 32) out[p + 3] = a;
      if (a === 0) out[maskRow + (x >> 3)]! |= 0x80 >> (x & 7);
    }
  }
  return out;
}

async function pixelAt(image: Buffer, x: number, y: number) {
  const { data, info } = await sharp(image)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

describe('siteKey', () => {
  it('is the lower-cased host without www.', () => {
    expect(siteKey('https://www.SeriousEats.com/classic-risotto')).toBe('seriouseats.com');
    expect(siteKey('http://smittenkitchen.com/2010/01/soup/')).toBe('smittenkitchen.com');
    expect(siteKey('https://cooking.nytimes.com/recipes/1')).toBe('cooking.nytimes.com');
    expect(siteKey('  https://example.com./a  ')).toBe('example.com');
  });

  it('is null for no link, or one that is not http(s)', () => {
    expect(siteKey(null)).toBeNull();
    expect(siteKey('')).toBeNull();
    expect(siteKey('not a url')).toBeNull();
    expect(siteKey('ftp://example.com/x')).toBeNull();
    expect(siteKey('mailto:a@example.com')).toBeNull();
  });
});

describe('iconLinks', () => {
  const page = new URL('https://recipes.example/2020/soup/');

  it('lists icon links largest first, apple touch icons as 180px, resolved against the page', () => {
    const html = `<head>
      <link rel="icon" href="/fav-32.png" sizes="32x32">
      <link rel="apple-touch-icon" href="touch.png">
      <link rel="icon" href="https://cdn.example/fav-192.png" sizes="192x192">
      <link rel="shortcut icon" href="/favicon.ico">
      <link rel="stylesheet" href="/site.css">
    </head>`;
    expect(iconLinks(html, page)).toEqual([
      'https://cdn.example/fav-192.png',
      'https://recipes.example/2020/soup/touch.png',
      'https://recipes.example/fav-32.png',
      'https://recipes.example/favicon.ico',
    ]);
  });

  it('skips SVG and mask icons, and decodes entities in hrefs', () => {
    const html = `
      <link rel="icon" href="/icon.svg" type="image/svg+xml">
      <link rel="icon" href="/scalable" sizes="any">
      <link rel="mask-icon" href="/pin.svg" color="#000">
      <link rel=icon href="/i.jpg?fit=32%2C32&#038;ssl=1">`;
    expect(iconLinks(html, page)).toEqual(['https://recipes.example/i.jpg?fit=32%2C32&ssl=1']);
  });

  it('ignores links in comments and scripts', () => {
    const html = `<!-- <link rel="icon" href="/old.png"> -->
      <script>document.write('<link rel="icon" href="/js.png">')</script>`;
    expect(iconLinks(html, page)).toEqual([]);
  });
});

describe('iconPng', () => {
  it('makes a PNG, JPEG or GIF into a 64×64 PNG', async () => {
    for (const input of [
      await png(180),
      new Uint8Array(
        await sharp(await png(48))
          .jpeg()
          .toBuffer(),
      ),
      new Uint8Array(
        await sharp(await png(16))
          .gif()
          .toBuffer(),
      ),
    ]) {
      const out = await iconPng(input);
      expect(out).not.toBeNull();
      const meta = await sharp(out!).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(['png', ICON_SIZE, ICON_SIZE]);
    }
  });

  it('pads a wide icon to a square with transparency', async () => {
    const wide = await sharp({
      create: { width: 64, height: 32, channels: 4, background: { r: 0, g: 0, b: 255, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const out = (await iconPng(new Uint8Array(wide)))!;
    expect((await pixelAt(out, 32, 2))[3]).toBe(0);
    expect(await pixelAt(out, 32, 32)).toEqual([0, 0, 255, 255]);
  });

  it('reads the largest PNG in an ICO file', async () => {
    const small = await png(16);
    const large = await png(48);
    const out = await iconPng(
      ico([
        { width: 16, bpp: 32, data: small },
        { width: 48, bpp: 32, data: large },
      ]),
    );
    expect(out).not.toBeNull();
    expect((await sharp(out!).metadata()).width).toBe(ICON_SIZE);
  });

  it('reads a 32-bit bitmap ICO, keeping its alpha', async () => {
    // Left half red and opaque, right half transparent.
    const data = dib(16, 32, (x) => (x < 8 ? [255, 0, 0, 255] : [0, 0, 0, 0]));
    const out = (await iconPng(ico([{ width: 16, bpp: 32, data }])))!;
    expect(await pixelAt(out, 4, 32)).toEqual([255, 0, 0, 255]);
    expect((await pixelAt(out, 60, 32))[3]).toBe(0);
  });

  it('reads a 24-bit bitmap ICO, taking transparency from its mask', async () => {
    // Top half green; bottom half masked out.
    const data = dib(16, 24, (_x, y) => (y < 8 ? [0, 255, 0, 255] : [9, 9, 9, 0]));
    const out = (await iconPng(ico([{ width: 16, bpp: 24, data }])))!;
    expect(await pixelAt(out, 32, 4)).toEqual([0, 255, 0, 255]);
    expect((await pixelAt(out, 32, 60))[3]).toBe(0);
  });

  it('is null for anything else', async () => {
    expect(await iconPng(new TextEncoder().encode('<html>not an icon</html>'))).toBeNull();
    expect(await iconPng(new Uint8Array([0, 0, 1, 0, 1, 0]))).toBeNull(); // ICO with no entries
    expect(
      await iconPng(ico([{ width: 16, bpp: 8, data: new Uint8Array(100) }])), // 8-bit: unsupported
    ).toBeNull();
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16"/></svg>',
    );
    expect(await iconPng(svg)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// The fake internet

let pages: Record<string, { status?: number; type: string; body: Uint8Array | string }>;
let gets: string[];

beforeEach(() => {
  pages = {};
  gets = [];
  setFetchTransport({
    async lookup(host) {
      if (host.endsWith('.example')) return [{ address: '93.184.216.34', family: 4 }];
      if (host === 'home.test') return [{ address: '192.168.1.20', family: 4 }];
      throw new Error('ENOTFOUND');
    },
    async get(url) {
      gets.push(url.href);
      const page = pages[url.href];
      if (!page) return new Response('Not found', { status: 404 });
      const body = typeof page.body === 'string' ? page.body : new Uint8Array(page.body);
      return new Response(body, {
        status: page.status ?? 200,
        headers: { 'content-type': page.type },
      });
    },
  });
});
afterEach(() => setFetchTransport(null));

const html = (head: string) => ({ type: 'text/html', body: `<html><head>${head}</head></html>` });

describe('findSiteIcon', () => {
  it("uses the linked page's best icon", async () => {
    pages['https://recipes.example/soup'] = html(
      '<link rel="icon" href="/small.png" sizes="16x16"><link rel="apple-touch-icon" href="/touch.png">',
    );
    pages['https://recipes.example/touch.png'] = { type: 'image/png', body: await png(180) };
    const out = await findSiteIcon('https://recipes.example/soup');
    expect(out).not.toBeNull();
    expect(gets).toEqual(['https://recipes.example/soup', 'https://recipes.example/touch.png']);
  });

  it('falls back to the next icon, then /favicon.ico', async () => {
    pages['https://recipes.example/soup'] = html('<link rel="icon" href="/broken.png">');
    pages['https://recipes.example/broken.png'] = { type: 'image/png', body: 'not a png' };
    pages['https://recipes.example/favicon.ico'] = {
      type: 'image/x-icon',
      body: ico([{ width: 32, bpp: 32, data: await png(32) }]),
    };
    expect(await findSiteIcon('https://recipes.example/soup')).not.toBeNull();
    expect(gets.at(-1)).toBe('https://recipes.example/favicon.ico');
  });

  it('tries /favicon.ico when the page refuses the server (as Serious Eats does)', async () => {
    pages['https://recipes.example/soup'] = { status: 403, type: 'text/html', body: 'Forbidden' };
    pages['https://recipes.example/favicon.ico'] = {
      type: 'application/octet-stream',
      body: await png(16),
    };
    expect(await findSiteIcon('https://recipes.example/soup')).not.toBeNull();
  });

  it('refuses icons at home addresses, like any outbound fetch', async () => {
    pages['https://recipes.example/soup'] = html(
      '<link rel="icon" href="http://home.test/router.png">',
    );
    pages['http://home.test/router.png'] = { type: 'image/png', body: await png(32) };
    expect(await findSiteIcon('https://recipes.example/soup')).toBeNull();
    expect(gets).not.toContain('http://home.test/router.png');
  });

  it('is null when nothing usable is found, and gives up when out of time', async () => {
    expect(await findSiteIcon('https://recipes.example/nothing')).toBeNull();
    expect(await findSiteIcon('not a url')).toBeNull();
    setFetchTransport({ lookup: () => new Promise(() => {}) });
    const started = Date.now();
    expect(await findSiteIcon('https://recipes.example/slow', 100)).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

// ---------------------------------------------------------------------------
// Through the API

let t: TestServer;
afterEach(() => t?.cleanup());

describe('site icons on dishes', () => {
  /** A finder that counts its calls and finds an icon for every link. */
  function counting(found = true) {
    const calls: string[] = [];
    const find = async (link: string) => {
      calls.push(link);
      return found ? Buffer.from(await png(64)) : null;
    };
    return { calls, find };
  }

  const siteRows = () => t.db.select().from(site).all();

  it('looks up a new site on save, stores one icon file, and every dish from the site shows it', async () => {
    const finder = counting();
    t = await createTestServer({ findSiteIcon: finder.find });
    const first = Dish.parse(
      (
        await t.api('POST', '/dishes', {
          name: 'Soup',
          linkUrl: 'https://www.recipes.example/soup',
        })
      ).body,
    );
    expect(finder.calls).toEqual(['https://www.recipes.example/soup']);
    const [row] = siteRows();
    expect(row).toMatchObject({ host: 'recipes.example', householdId: t.household.id });
    expect(row!.iconId).toBeTruthy();
    expect(first.siteIcon).toBe(`/photos/${row!.iconId}.png`);
    expect(existsSync(join(t.photos.dir, `${row!.iconId}.png`))).toBe(true);

    // The same site, without www.: no second lookup, the same icon.
    const second = Dish.parse(
      (await t.api('POST', '/dishes', { name: 'Stew', linkUrl: 'https://recipes.example/stew' }))
        .body,
    );
    expect(finder.calls).toHaveLength(1);
    expect(second.siteIcon).toBe(first.siteIcon);

    // It is on the list, the dish page and plan cards.
    const list = DishListItem.array().parse((await t.api('GET', '/dishes')).body);
    expect(list.map((d) => d.siteIcon)).toEqual([first.siteIcon, first.siteIcon]);
    const detail = DishDetail.parse((await t.api('GET', `/dishes/${first.id}`)).body);
    expect(detail.siteIcon).toBe(first.siteIcon);
    t.make.cook({ dishId: first.id });
    const plan = PlanView.parse((await t.api('GET', `/plan?from=${t.today}&to=${t.today}`)).body);
    expect(plan.days[0]!.cooks[0]!.dish.siteIcon).toBe(first.siteIcon);

    // The icon file is served.
    const res = await t.app.request(first.siteIcon!);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
  });

  it('a dish with no link, or a link to a site with no icon, has none', async () => {
    const finder = counting(false);
    t = await createTestServer({ findSiteIcon: finder.find });
    const plain = Dish.parse((await t.api('POST', '/dishes', { name: 'Toast' })).body);
    expect(plain.siteIcon).toBeNull();
    expect(finder.calls).toEqual([]);
    const linked = Dish.parse(
      (await t.api('POST', '/dishes', { name: 'Soup', linkUrl: 'https://recipes.example/soup' }))
        .body,
    );
    expect(linked.siteIcon).toBeNull();
    expect(siteRows()).toEqual([
      expect.objectContaining({ host: 'recipes.example', iconId: null }),
    ]);
  });

  it('looks for a missing icon again on save, but at most once a week', async () => {
    const finder = counting(false);
    t = await createTestServer({ findSiteIcon: finder.find });
    const d = Dish.parse(
      (await t.api('POST', '/dishes', { name: 'Soup', linkUrl: 'https://recipes.example/soup' }))
        .body,
    );
    const link = { linkUrl: 'https://recipes.example/soup' };
    await t.api('PATCH', `/dishes/${d.id}`, link);
    expect(finder.calls).toHaveLength(1);
    t.clock.now = new Date(t.clock.now.getTime() + 8 * 24 * 60 * 60 * 1000);
    await t.api('PATCH', `/dishes/${d.id}`, link);
    expect(finder.calls).toHaveLength(2);
  });

  it('an edit that adds a link looks up its site; one that leaves the link out does not', async () => {
    const finder = counting();
    t = await createTestServer({ findSiteIcon: finder.find });
    const d = t.make.dish({ name: 'Soup' });
    await t.api('PATCH', `/dishes/${d.id}`, { notes: 'More salt' });
    expect(finder.calls).toEqual([]);
    const edited = Dish.parse(
      (await t.api('PATCH', `/dishes/${d.id}`, { linkUrl: 'https://recipes.example/soup' })).body,
    );
    expect(finder.calls).toHaveLength(1);
    expect(edited.siteIcon).toMatch(/^\/photos\/.+\.png$/);
  });

  it('a failing search never fails the save', async () => {
    t = await createTestServer({
      findSiteIcon: async () => {
        throw new Error('boom');
      },
    });
    const res = await t.api('POST', '/dishes', {
      name: 'Soup',
      linkUrl: 'https://recipes.example/soup',
    });
    expect(res.status).toBe(201);
    expect(Dish.parse(res.body).siteIcon).toBeNull();
  });

  it('two saves at once for a new site look it up once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const finder = counting();
    t = await createTestServer({
      findSiteIcon: async (link) => {
        await gate;
        return finder.find(link);
      },
    });
    const both = Promise.all([
      t.api('POST', '/dishes', { name: 'Soup', linkUrl: 'https://recipes.example/soup' }),
      t.api('POST', '/dishes', { name: 'Stew', linkUrl: 'https://recipes.example/stew' }),
    ]);
    await new Promise((r) => setTimeout(r, 20));
    release();
    const [a, b] = await both;
    expect(finder.calls).toHaveLength(1);
    expect(Dish.parse(a.body).siteIcon).toBe(Dish.parse(b.body).siteIcon);
    expect(siteRows()).toHaveLength(1);
  });

  it('backfill looks up every linked site with no row, once each', async () => {
    const finder = counting();
    t = await createTestServer();
    t.make.dish({ name: 'A', linkUrl: 'https://recipes.example/a' });
    t.make.dish({ name: 'B', linkUrl: 'https://www.recipes.example/b' });
    t.make.dish({ name: 'C', linkUrl: 'https://other.example/c' });
    t.make.dish({ name: 'D' });
    const deps = {
      db: t.db,
      photos: t.photos,
      householdId: t.household.id,
      now: () => t.clock.now.toISOString(),
      newId: (() => {
        let n = 0;
        return () => `icon-${++n}`;
      })(),
      find: finder.find,
    };
    expect(await backfillSiteIcons(deps)).toBe(2);
    expect(finder.calls).toEqual(['https://recipes.example/a', 'https://other.example/c']);
    expect(
      siteRows()
        .map((s) => s.host)
        .sort(),
    ).toEqual(['other.example', 'recipes.example']);
    expect(await backfillSiteIcons(deps)).toBe(0);
    const [row] = t.db.select().from(site).where(eq(site.host, 'other.example')).all();
    expect(existsSync(join(t.photos.dir, `${row!.iconId}.png`))).toBe(true);
  });
});
