/**
 * Discover on the server (design section 5 Discover, section 9 Recipe feeds,
 * 6.9): parsing feeds, a run over the sources (robots.txt included), and the
 * routes.
 */
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import type { RecipeSource } from '../../src/shared/sources';
import { IdeasView } from '../../src/shared/types';
import { feedItem } from '../../src/server/db/schema';
import { setFetchTransport } from '../../src/server/fetch-guard';
import { PAGES_PER_RUN, parseFeed, runFeeds } from '../../src/server/feeds';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => {
  setFetchTransport(null);
  t?.cleanup();
});

// ---------------------------------------------------------------------------
// Parsing

const base = new URL('https://example.com/feed/');

describe('parseFeed', () => {
  it('reads RSS items: CDATA titles, entities, dates and media images', () => {
    const xml = `<?xml version="1.0"?>
      <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>
        <title>Site</title><link>https://example.com</link>
        <item>
          <title><![CDATA[Mac & Cheese <em>Recipe</em>]]></title>
          <link>https://example.com/mac/</link>
          <pubDate>Fri, 13 Nov 2026 16:18:34 GMT</pubDate>
          <media:content url="https://img.example.com/mac.jpg" medium="image" width="600"/>
        </item>
        <item>
          <title>Fish &amp;amp; chips</title>
          <link>
            /fish/
          </link>
          <media:thumbnail url="https://img.example.com/fish.jpg?a=1&amp;b=2" />
        </item>
        <!-- <item><title>commented out</title><link>https://example.com/no</link></item> -->
      </channel></rss>`;
    expect(parseFeed(xml, base)).toEqual([
      {
        link: 'https://example.com/mac/',
        title: 'Mac & Cheese Recipe',
        publishedAt: '2026-11-13T16:18:34.000Z',
        imageUrl: 'https://img.example.com/mac.jpg',
      },
      {
        link: 'https://example.com/fish/',
        title: 'Fish & chips',
        publishedAt: null,
        imageUrl: 'https://img.example.com/fish.jpg?a=1&b=2',
      },
    ]);
  });

  it('falls back to an image enclosure, then the first image in the content', () => {
    const xml = `<rss><channel>
      <item><title>a</title><link>https://example.com/a</link>
        <enclosure url="https://example.com/a.mp3" type="audio/mpeg"/>
        <enclosure url="https://example.com/a.jpg" type="image/jpeg"/></item>
      <item><title>b</title><link>https://example.com/b</link>
        <content:encoded><![CDATA[<p>Hi</p><img width="640" src="https://i0.wp.com/b.jpg?fit=640%2C427&#038;ssl=1" />]]></content:encoded></item>
      <item><title>c</title><link>https://example.com/c</link>
        <description>&lt;img src="https://example.com/c.jpg"&gt;</description></item>
      <item><title>d</title><link>https://example.com/d</link>
        <media:content url="https://example.com/d.mp4" type="video/mp4"/></item>
    </channel></rss>`;
    expect(parseFeed(xml, base).map((e) => e.imageUrl)).toEqual([
      'https://example.com/a.jpg',
      'https://i0.wp.com/b.jpg?fit=640%2C427&ssl=1',
      'https://example.com/c.jpg',
      null,
    ]);
  });

  it('reads Atom entries', () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <title type="html">Soup &amp;lt;3</title>
        <link rel="edit" href="https://example.com/edit/1"/>
        <link rel="alternate" type="text/html" href="https://example.com/soup"/>
        <updated>2026-11-14T08:00:00Z</updated>
      </entry>
      <entry><title>Stew</title><link href="stew"/><published>2026-11-12T08:00:00+01:00</published></entry>
    </feed>`;
    expect(parseFeed(xml, base)).toEqual([
      {
        link: 'https://example.com/soup',
        title: 'Soup <3',
        publishedAt: '2026-11-14T08:00:00.000Z',
        imageUrl: null,
      },
      {
        link: 'https://example.com/feed/stew',
        title: 'Stew',
        publishedAt: '2026-11-12T07:00:00.000Z',
        imageUrl: null,
      },
    ]);
  });

  it('skips entries without a usable link', () => {
    const xml = `<rss><channel>
      <item><title>none</title></item>
      <item><title>bad</title><link>javascript:alert(1)</link></item>
      <item><title>ok</title><link>https://example.com/ok</link></item>
    </channel></rss>`;
    expect(parseFeed(xml, base).map((e) => e.title)).toEqual(['ok']);
  });
});

// ---------------------------------------------------------------------------
// Runs, against a tiny fake internet

type Handler = () => Response | Promise<Response>;
let pages: Record<string, Handler> = {};
let gets: string[] = [];

function internet(map: Record<string, Handler>) {
  pages = map;
  gets = [];
  setFetchTransport({
    async lookup() {
      return [{ address: '93.184.216.34', family: 4 }];
    },
    async get(url) {
      gets.push(url.href);
      const handler = pages[url.href];
      return handler ? handler() : new Response('not found', { status: 404 });
    },
  });
}

const xmlFeed = (items: { link: string; title: string; date?: string }[]) => () =>
  new Response(
    `<rss><channel>${items
      .map(
        (i) =>
          `<item><title>${i.title}</title><link>${i.link}</link>${i.date ? `<pubDate>${i.date}</pubDate>` : ''}</item>`,
      )
      .join('')}</channel></rss>`,
    { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } },
  );

const recipePage = (name: string) => () =>
  new Response(
    `<html><head><meta property="og:image" content="https://img.example.com/${encodeURIComponent(name)}.jpg">
      <script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Recipe',
        name,
        recipeIngredient: ['1 egg'],
        recipeInstructions: [{ '@type': 'HowToStep', text: 'Cook it.' }],
      })}</script></head></html>`,
    { headers: { 'content-type': 'text/html' } },
  );
const articlePage = () =>
  new Response('<html><head><title>Ten pies</title></head></html>', {
    headers: { 'content-type': 'text/html' },
  });

const one: RecipeSource = {
  key: 'smitten-kitchen',
  name: 'Smitten Kitchen',
  site: 'https://one.example/',
  feed: 'https://one.example/feed',
};
const two: RecipeSource = {
  key: 'bon-appetit',
  name: 'Bon Appétit',
  site: 'https://two.example/',
  feed: 'https://two.example/rss',
  paths: /^\/recipe\//,
};

function deps(sources: RecipeSource[], log: string[] = []) {
  let seq = 0;
  return {
    db: t.db,
    photos: t.photos,
    householdId: t.household.id,
    now: () => t.clock.now.toISOString(),
    newId: () => `n-run-${++seq}`,
    sources,
    log: (m: string) => log.push(m),
    findSiteIcon: async () => null,
  };
}

const rows = () => t.db.select().from(feedItem).all();
const recently = (days: number) => new Date(Date.now() - days * 86_400_000).toUTCString();

describe('runFeeds', () => {
  it('stores new items, reads their pages once, and keeps only recipes', async () => {
    t = await createTestServer();
    t.clock.now = new Date();
    internet({
      [one.feed]: xmlFeed([
        { link: 'https://one.example/pie/?utm_source=rss', title: 'pie', date: recently(1) },
        { link: 'https://one.example/roundup/', title: 'Ten pies', date: recently(2) },
      ]),
      [two.feed]: xmlFeed([
        { link: 'https://two.example/recipe/stew', title: 'Stew Recipe', date: recently(1) },
        { link: 'https://two.example/gallery/pies', title: 'Pies', date: recently(1) },
      ]),
      'https://one.example/pie/': recipePage('Pie'),
      'https://one.example/roundup/': articlePage,
      'https://two.example/recipe/stew': recipePage('Beef stew'),
    });
    const result = await runFeeds(deps([one, two]));
    expect(result).toEqual({ added: 3, checked: 3, failed: [] });

    const stored = rows();
    expect(stored.map((r) => r.url).sort()).toEqual([
      'https://one.example/pie/',
      'https://one.example/roundup/',
      'https://two.example/recipe/stew',
    ]);
    const stew = stored.find((r) => r.url.includes('stew'))!;
    expect(stew).toMatchObject({ source: 'bon-appetit', feedTitle: 'Stew', hasRecipe: true });
    // Only what the card needs: the recipe is read again on Save.
    expect(stew.preview).toEqual({
      title: 'Beef stew',
      imageUrl: 'https://img.example.com/Beef%20stew.jpg',
    });
    expect(stored.find((r) => r.url.includes('roundup'))).toMatchObject({ hasRecipe: false });

    // A second run adds nothing and reads no page again.
    gets = [];
    expect(await runFeeds(deps([one, two]))).toEqual({ added: 0, checked: 0, failed: [] });
    expect(gets.filter((g) => !g.endsWith('/robots.txt')).sort()).toEqual([one.feed, two.feed]);

    // On Ideas: the recipes, not the roundup.
    const view = IdeasView.parse((await t.api('GET', '/ideas')).body);
    expect(view.discover.map((c) => c.name).sort()).toEqual(['Beef stew', 'Pie']);
  });

  it('honours robots.txt: a page or feed it disallows is not read, and not shown', async () => {
    t = await createTestServer();
    t.clock.now = new Date();
    const robots = (text: string) => () =>
      new Response(text, { headers: { 'content-type': 'text/plain' } });
    internet({
      'https://one.example/robots.txt': robots('User-agent: *\nDisallow: /private/\n'),
      // Names us: our group applies, not the * one.
      'https://two.example/robots.txt': robots(
        'User-agent: *\nAllow: /\n\nUser-agent: CrowdPleasers\nDisallow: /rss\n',
      ),
      [one.feed]: xmlFeed([
        { link: 'https://one.example/pie/', title: 'Pie', date: recently(1) },
        { link: 'https://one.example/private/stew', title: 'Stew', date: recently(1) },
      ]),
      [two.feed]: xmlFeed([
        { link: 'https://two.example/recipe/a', title: 'A', date: recently(1) },
      ]),
      'https://one.example/pie/': recipePage('Pie'),
      'https://one.example/private/stew': recipePage('Stew'),
    });
    const log: string[] = [];
    const result = await runFeeds(deps([one, two], log));
    expect(result).toEqual({ added: 2, checked: 2, failed: ['bon-appetit'] });
    expect(gets).not.toContain(two.feed);
    expect(gets).not.toContain('https://one.example/private/stew');
    // Each site's robots.txt is read once in a run.
    expect(gets.filter((g) => g === 'https://one.example/robots.txt')).toHaveLength(1);
    expect(log.join('\n')).toMatch(/Bon Appétit: robots.txt disallows the feed/);
    expect(log.join('\n')).toMatch(/robots.txt disallows https:\/\/one.example\/private\/stew/);

    const view = IdeasView.parse((await t.api('GET', '/ideas')).body);
    expect(view.discover.map((c) => c.name)).toEqual(['Pie']);
  });

  it('reads nothing from a site whose robots.txt cannot be read', async () => {
    t = await createTestServer();
    t.clock.now = new Date();
    internet({
      'https://one.example/robots.txt': () => new Response('busy', { status: 503 }),
      [one.feed]: xmlFeed([{ link: 'https://one.example/a', title: 'A', date: recently(1) }]),
    });
    expect(await runFeeds(deps([one]))).toEqual({
      added: 0,
      checked: 0,
      failed: ['smitten-kitchen'],
    });
    expect(gets).toEqual(['https://one.example/robots.txt']);
  });

  it('carries on past a feed that fails, and logs it', async () => {
    t = await createTestServer();
    t.clock.now = new Date();
    internet({
      [one.feed]: () => new Response('blocked', { status: 403 }),
      [two.feed]: xmlFeed([
        { link: 'https://two.example/recipe/a', title: 'A', date: recently(1) },
      ]),
      'https://two.example/recipe/a': recipePage('A'),
    });
    const log: string[] = [];
    const result = await runFeeds(deps([one, two], log));
    expect(result).toEqual({ added: 1, checked: 1, failed: ['smitten-kitchen'] });
    expect(log.join('\n')).toMatch(/Smitten Kitchen: could not read the feed/);
  });

  it('tries a page that could not be fetched again during its first day, then leaves it', async () => {
    t = await createTestServer();
    const start = new Date();
    t.clock.now = start;
    internet({
      [one.feed]: xmlFeed([{ link: 'https://one.example/a', title: 'A', date: recently(0) }]),
      'https://one.example/a': () => new Response('busy', { status: 503 }),
    });
    expect((await runFeeds(deps([one]))).checked).toBe(1);
    expect(rows()[0]).toMatchObject({ hasRecipe: false, preview: null });
    expect(rows()[0]!.checkedAt).not.toBeNull();

    t.clock.now = new Date(start.getTime() + 6 * 3600_000);
    pages['https://one.example/a'] = recipePage('A');
    expect((await runFeeds(deps([one]))).checked).toBe(1);
    expect(rows()[0]).toMatchObject({ hasRecipe: true });

    // A page that failed for a whole day is left.
    t.db.update(feedItem).set({ hasRecipe: false, preview: null }).run();
    t.clock.now = new Date(start.getTime() + 25 * 3600_000);
    expect((await runFeeds(deps([one]))).checked).toBe(0);
  });

  it('reads at most PAGES_PER_RUN pages a run, newest first, and none too old to show', async () => {
    t = await createTestServer();
    t.clock.now = new Date();
    const items = Array.from({ length: PAGES_PER_RUN + 3 }, (_, i) => ({
      link: `https://one.example/r${i}`,
      title: `R${i}`,
      date: recently(i),
    }));
    items.push({ link: 'https://one.example/old', title: 'Old', date: recently(45) });
    const map: Record<string, Handler> = { [one.feed]: xmlFeed(items) };
    for (const i of items) map[i.link] = recipePage(i.title);
    internet(map);

    expect(await runFeeds(deps([one]))).toMatchObject({
      added: items.length,
      checked: PAGES_PER_RUN,
    });
    const read = rows()
      .filter((r) => r.checkedAt)
      .map((r) => r.feedTitle);
    expect(read).toEqual(items.slice(0, PAGES_PER_RUN).map((i) => i.title));
    // The next run reads the rest that could still be shown, not the old one.
    expect((await runFeeds(deps([one]))).checked).toBe(3);
    expect(rows().find((r) => r.feedTitle === 'Old')!.checkedAt).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Routes

describe('new recipe routes', () => {
  it('gives each card its link and whether its site needs a subscription', async () => {
    t = await createTestServer();
    const n = t.make.feedItem({
      source: 'nyt-cooking',
      url: 'https://cooking.nytimes.com/recipes/1-pie',
    });
    const view = IdeasView.parse((await t.api('GET', '/ideas')).body);
    expect(view.discover).toMatchObject([
      {
        id: n.id,
        name: n.preview!.title,
        linkUrl: n.url,
        subscription: true,
        source: { key: 'nyt-cooking', name: 'NYT Cooking' },
      },
    ]);
    // There is no page for a new recipe in the app any more (design 6.10).
    expect((await t.api('GET', `/new-recipes/${n.id}`)).status).toBe(404);
  });

  it('hides one for the household, and Undo brings it back', async () => {
    t = await createTestServer();
    const n = t.make.feedItem();
    const shelf = async () =>
      IdeasView.parse((await t.api('GET', '/ideas')).body).discover.map((c) => c.id);
    expect(await shelf()).toEqual([n.id]);

    expect((await t.api('POST', `/new-recipes/${n.id}/hide`)).status).toBe(204);
    expect(await shelf()).toEqual([]);
    expect(t.db.select().from(feedItem).where(eq(feedItem.id, n.id)).get()!.hiddenAt).toBe(
      t.clock.now.toISOString(),
    );

    expect((await t.api('DELETE', `/new-recipes/${n.id}/hide`)).status).toBe(204);
    expect(await shelf()).toEqual([n.id]);
    expect((await t.api('POST', '/new-recipes/nope/hide')).status).toBe(404);
  });

  it('is saved once a dish links to it, which takes it off the shelf', async () => {
    t = await createTestServer();
    const n = t.make.feedItem({ url: 'https://smittenkitchen.com/2026/11/pierogi/' });
    const res = await t.api<{ id: string }>('POST', '/dishes', {
      name: n.preview!.title,
      linkUrl: 'https://www.smittenkitchen.com/2026/11/pierogi',
    });
    expect(res.status).toBe(201);
    const view = IdeasView.parse((await t.api('GET', '/ideas')).body);
    expect(view.discover).toEqual([]);
    // It is a dish now: never cooked, with a link, so Try something new.
    expect(
      view.shelves.find((s) => s.key === 'try-something-new')!.dishes.map((d) => d.id),
    ).toEqual([res.body.id]);
  });

  it('leaves recipes published over 30 days ago off the shelf', async () => {
    t = await createTestServer();
    t.make.feedItem({ publishedAt: `${addDays(t.today, -31)}T12:00:00.000Z` });
    const view = IdeasView.parse((await t.api('GET', '/ideas')).body);
    expect(view.discover).toEqual([]);
  });
});
