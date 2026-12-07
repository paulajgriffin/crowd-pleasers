/**
 * Support for end-to-end tests against the real server. Enabled only with
 * E2E=1, and never in production (index.ts refuses the combination).
 *
 * - `POST /api/__test/reset` wipes the household's data, photos and usage log
 *   and loads the fixtures again (photos as a canned image), so every Playwright test starts
 *   from the same data, just like the fake does on each page load.
 * - `GET /api/__test/usage` reads the usage log back (its events, oldest first,
 *   and the devices), for the one spec that checks it. The app itself has no
 *   way to read the log (design section 5, Usage log).
 * - A canned outbound transport: the recipe links in the fixtures answer with
 *   small pages carrying the fixtures' preview title, image and recipe data
 *   (JSON-LD), and those images answer with a generated JPEG. The fixture
 *   site icons, and `/favicon.ico` on the recipe sites, answer with a generated
 *   PNG. The fixture new recipes' photos (Discover) answer with the JPEG too.
 *   Every other host fails to resolve.
 *   The real link-preview parsing and fetch safety checks still run; nothing
 *   touches the internet.
 */
import { rmSync, mkdirSync } from 'node:fs';
import { asc } from 'drizzle-orm';
import { Hono } from 'hono';
import sharp from 'sharp';
import {
  fixtureLinkPreviews,
  fixtureNewRecipePhotoUrls,
  fixturePhotoUrls,
  fixtureSiteIconUrls,
} from '../shared/fixtures';
import type { AppEnv } from './context';
import {
  calendarFeed,
  cook,
  dayNote,
  device,
  dish,
  feedback,
  feedItem,
  person,
  photo,
  site,
  usageEvent,
} from './db/schema';
import { FetchRefused, setFetchTransport } from './fetch-guard';
import { seed } from './seed';

export function testingRoutes() {
  const r = new Hono<AppEnv>();
  r.post('/__test/reset', async (c) => {
    const { db, photos, household } = c.var;
    db.transaction((tx) => {
      tx.delete(usageEvent).run();
      tx.delete(device).run();
      tx.delete(calendarFeed).run();
      tx.delete(feedItem).run();
      tx.delete(dayNote).run();
      tx.delete(site).run();
      tx.delete(feedback).run();
      tx.delete(photo).run();
      tx.delete(cook).run();
      tx.delete(dish).run();
      tx.delete(person).run();
    });
    rmSync(photos.dir, { recursive: true, force: true });
    mkdirSync(photos.dir, { recursive: true });
    await seed(db, photos, {
      household,
      timezone: household.timezone,
      householdName: household.name,
      photos: async (url) => new Uint8Array(await (icons.has(url) ? png() : jpeg())),
    });
    return c.json({ ok: true });
  });
  r.get('/__test/usage', (c) => {
    const { db } = c.var;
    return c.json({
      events: db.select().from(usageEvent).orderBy(asc(usageEvent.eventTime)).all(),
      devices: db.select().from(device).all(),
    });
  });
  return r;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

let cannedJpeg: Promise<Buffer> | null = null;
const jpeg = () =>
  (cannedJpeg ??= sharp({
    create: { width: 800, height: 600, channels: 3, background: { r: 214, g: 120, b: 80 } },
  })
    .jpeg()
    .toBuffer());

const icons = new Set(Object.values(fixtureSiteIconUrls));

let cannedPng: Promise<Buffer> | null = null;
const png = () =>
  (cannedPng ??= sharp({
    create: { width: 32, height: 32, channels: 4, background: { r: 196, g: 92, b: 60, alpha: 1 } },
  })
    .png()
    .toBuffer());

/** Route all outbound fetches to canned fixture pages and images. */
export function useCannedFetch(): void {
  // The fixture new recipes' photos too, which Save (Discover) downloads.
  const images = new Set([
    ...Object.values(fixturePhotoUrls),
    ...Object.values(fixtureNewRecipePhotoUrls),
  ]);
  const pageHosts = new Set(Object.keys(fixtureLinkPreviews).map((u) => new URL(u).hostname));
  setFetchTransport({
    async lookup(hostname) {
      const known = [...Object.keys(fixtureLinkPreviews), ...images, ...icons].some(
        (u) => new URL(u).hostname === hostname,
      );
      if (!known) throw new FetchRefused('dns', `No canned host ${hostname}`);
      return [{ address: '93.184.216.34', family: 4 }];
    },
    async get(url) {
      const href = url.href;
      const preview = fixtureLinkPreviews[href];
      if (preview) {
        const meta = [
          `<meta property="og:title" content="${escapeHtml(preview.pageTitle ?? preview.title)}">`,
          preview.imageUrl
            ? `<meta property="og:image" content="${escapeHtml(preview.imageUrl)}">`
            : '',
          preview.recipe
            ? `<script type="application/ld+json">${JSON.stringify(preview.recipe).replace(/</g, '\\u003c')}</script>`
            : '',
        ].join('');
        return new Response(`<!doctype html><html><head>${meta}</head><body></body></html>`, {
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      if (images.has(href)) {
        return new Response(new Uint8Array(await jpeg()), {
          headers: { 'content-type': 'image/jpeg' },
        });
      }
      if (icons.has(href) || (pageHosts.has(url.hostname) && url.pathname === '/favicon.ico')) {
        return new Response(new Uint8Array(await png()), {
          headers: { 'content-type': 'image/png' },
        });
      }
      return new Response('Not found', { status: 404 });
    },
  });
}
