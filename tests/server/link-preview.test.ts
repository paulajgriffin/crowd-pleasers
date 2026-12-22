/**
 * The safe outbound fetch and the link preview (design section 9). No test
 * touches the internet: the DNS lookup and the single GET are swapped out.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBody, LinkPreview } from '../../src/shared/types';
import {
  fetchImage,
  FetchRefused,
  isPublicAddress,
  MAX_IMAGE_BYTES,
  nodeGet,
  safeFetch,
  setFetchTransport,
  type FetchFailure,
  type ResolvedAddress,
} from '../../src/server/fetch-guard';
import { fetchLinkPreview, parsePreview } from '../../src/server/link-preview';
import { dishName } from '../../src/shared/page';
import { useCannedFetch } from '../../src/server/testing';
import { fixtureLinkPreviews } from '../../src/shared/fixtures';
import { recipeExtras, recipeFromJsonLd, recipeToText } from '../../src/shared/recipe';
import { createTestServer, type TestServer } from '../helpers/server';

// ---------------------------------------------------------------------------
// A tiny fake internet

type Handler = (url: URL, to: ResolvedAddress, signal: AbortSignal) => Response | Promise<Response>;

let dns: Record<string, string[]>;
let pages: Record<string, Handler>;
let gets: { url: string; address: string }[];

beforeEach(() => {
  dns = { 'recipes.example': ['93.184.216.34'], 'cdn.example': ['2606:4700::1111'] };
  pages = {};
  gets = [];
  setFetchTransport({
    async lookup(host) {
      const addrs = dns[host];
      if (!addrs) throw new Error('ENOTFOUND');
      return addrs.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
    },
    async get(url, to, signal) {
      gets.push({ url: url.href, address: to.address });
      const handler = pages[url.href];
      if (!handler) return new Response('not found', { status: 404 });
      return handler(url, to, signal);
    },
  });
});
afterEach(() => setFetchTransport(null));

const html =
  (body: string, type = 'text/html; charset=utf-8') =>
  () =>
    new Response(body, { headers: { 'content-type': type } });
const redirect =
  (location: string, status = 302) =>
  () =>
    new Response(null, { status, headers: { location } });
const image =
  (bytes = 100, type = 'image/jpeg') =>
  () =>
    new Response(new Uint8Array(bytes), { headers: { 'content-type': type } });

const anyHtml = { maxBytes: 1024 * 1024, accept: () => true };

async function refusal(p: Promise<unknown>): Promise<FetchFailure> {
  try {
    await p;
  } catch (e) {
    if (e instanceof FetchRefused) return e.reason;
    throw e;
  }
  throw new Error('expected the fetch to be refused');
}

// ---------------------------------------------------------------------------

describe('which addresses may be fetched', () => {
  it.each([
    '127.0.0.1',
    '127.255.255.254',
    '10.0.0.1',
    '10.255.255.255',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '100.127.255.255',
    '0.0.0.0',
    '0.1.2.3',
    '224.0.0.1',
    '255.255.255.255',
    '192.0.2.1',
    '::',
    '::1',
    'fc00::1',
    'fd12:3456:789a::1',
    'fe80::1',
    'fe80::1%en0',
    'febf::1',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:10.0.0.1',
    '::ffff:192.168.0.1',
    '::ffff:169.254.169.254',
    '::127.0.0.1',
    '64:ff9b::10.0.0.1',
    '2002:c0a8:0101::1', // 6to4 of 192.168.1.1
    '2001:db8::1',
    'not an address',
    '',
  ])('refuses %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });

  it.each([
    '93.184.216.34',
    '8.8.8.8',
    '1.1.1.1',
    '172.15.255.255',
    '172.32.0.1',
    '100.63.255.255',
    '100.128.0.1',
    '192.169.0.1',
    '169.255.0.1',
    '2606:4700::1111',
    '2a00:1450:4009:820::200e',
    '::ffff:8.8.8.8',
    '64:ff9b::8.8.8.8',
  ])('allows %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });
});

describe('safeFetch', () => {
  it('fetches a public page, connecting to the address it checked', async () => {
    pages['https://recipes.example/soup'] = html('<title>Soup</title>');
    const res = await safeFetch('https://recipes.example/soup', anyHtml);
    expect(new TextDecoder().decode(res.body)).toBe('<title>Soup</title>');
    expect(res.contentType).toBe('text/html');
    expect(res.charset).toBe('utf-8');
    expect(gets).toEqual([{ url: 'https://recipes.example/soup', address: '93.184.216.34' }]);
  });

  it.each(['ftp://recipes.example/x', 'file:///etc/passwd', 'data:text/html,hi', 'javascript:1'])(
    'refuses the %s scheme',
    async (url) => {
      expect(await refusal(safeFetch(url, anyHtml))).toBe('url');
      expect(gets).toEqual([]);
    },
  );

  it('refuses URLs with credentials', async () => {
    expect(await refusal(safeFetch('http://user:pw@recipes.example/', anyHtml))).toBe('url');
  });

  it.each([
    'http://127.0.0.1/',
    'http://127.1/',
    'http://0x7f.0.0.1/',
    'http://2130706433/',
    'http://10.0.0.1:8080/admin',
    'http://192.168.1.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[fe80::1]/',
    'http://0.0.0.0:8787/api/people',
  ])('refuses the private address literal %s without connecting', async (url) => {
    expect(await refusal(safeFetch(url, anyHtml))).toBe('address');
    expect(gets).toEqual([]);
  });

  it('refuses a host name that resolves to a private address', async () => {
    dns['home.example'] = ['192.168.0.10'];
    dns['sneaky.example'] = ['93.184.216.34', '127.0.0.1'];
    dns['v6.example'] = ['fd00::5'];
    dns['mapped.example'] = ['::ffff:10.1.2.3'];
    for (const host of ['home.example', 'sneaky.example', 'v6.example', 'mapped.example']) {
      expect(await refusal(safeFetch(`http://${host}/`, anyHtml))).toBe('address');
    }
    expect(gets).toEqual([]);
  });

  it('fails for a host that does not resolve', async () => {
    expect(await refusal(safeFetch('http://nowhere.example/', anyHtml))).toBe('dns');
  });

  it('follows up to three redirects, relative ones included', async () => {
    pages['http://recipes.example/a'] = redirect('https://recipes.example/b', 301);
    pages['https://recipes.example/b'] = redirect('/c', 307);
    pages['https://recipes.example/c'] = redirect('https://cdn.example/d', 308);
    pages['https://cdn.example/d'] = html('done');
    const res = await safeFetch('http://recipes.example/a', anyHtml);
    expect(res.url.href).toBe('https://cdn.example/d');
    expect(gets.map((g) => g.address)).toEqual([
      '93.184.216.34',
      '93.184.216.34',
      '93.184.216.34',
      '2606:4700::1111',
    ]);
  });

  it('refuses a fourth redirect', async () => {
    pages['http://recipes.example/1'] = redirect('/2');
    pages['http://recipes.example/2'] = redirect('/3');
    pages['http://recipes.example/3'] = redirect('/4');
    pages['http://recipes.example/4'] = redirect('/5');
    pages['http://recipes.example/5'] = html('too far');
    expect(await refusal(safeFetch('http://recipes.example/1', anyHtml))).toBe('redirects');
    expect(gets).toHaveLength(4);
  });

  it('checks every redirect hop: a redirect to a private address is refused', async () => {
    dns['router.example'] = ['192.168.1.1'];
    pages['https://recipes.example/go'] = redirect('http://router.example/admin');
    expect(await refusal(safeFetch('https://recipes.example/go', anyHtml))).toBe('address');
    pages['https://recipes.example/go2'] = redirect('http://127.0.0.1:8787/api/people');
    expect(await refusal(safeFetch('https://recipes.example/go2', anyHtml))).toBe('address');
    pages['https://recipes.example/go3'] = redirect('http://[::1]/');
    expect(await refusal(safeFetch('https://recipes.example/go3', anyHtml))).toBe('address');
    pages['https://recipes.example/go4'] = redirect('file:///etc/passwd');
    expect(await refusal(safeFetch('https://recipes.example/go4', anyHtml))).toBe('url');
    // Only the first hop of each was ever requested.
    expect(gets.map((g) => g.url)).toEqual([
      'https://recipes.example/go',
      'https://recipes.example/go2',
      'https://recipes.example/go3',
      'https://recipes.example/go4',
    ]);
  });

  it('a redirect without a Location fails', async () => {
    pages['http://recipes.example/x'] = () => new Response(null, { status: 302 });
    expect(await refusal(safeFetch('http://recipes.example/x', anyHtml))).toBe('redirects');
  });

  it('a non-2xx answer fails', async () => {
    pages['http://recipes.example/gone'] = () => new Response('no', { status: 410 });
    expect(await refusal(safeFetch('http://recipes.example/gone', anyHtml))).toBe('status');
    expect(await refusal(safeFetch('http://recipes.example/missing', anyHtml))).toBe('status');
  });

  it('times out when the server never answers', async () => {
    let signalled = false;
    pages['http://recipes.example/slow'] = (_u, _t, signal) =>
      new Promise<Response>(() => signal.addEventListener('abort', () => (signalled = true)));
    const started = Date.now();
    const reason = await refusal(
      safeFetch('http://recipes.example/slow', { ...anyHtml, timeoutMs: 50 }),
    );
    expect(reason).toBe('timeout');
    expect(Date.now() - started).toBeLessThan(1000);
    expect(signalled).toBe(true);
  });

  it('times out when the body never finishes, or DNS never answers', async () => {
    pages['http://recipes.example/drip'] = () =>
      new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(new TextEncoder().encode('<html>'));
          },
          pull: () => new Promise(() => {}),
        }),
        { headers: { 'content-type': 'text/html' } },
      );
    expect(
      await refusal(safeFetch('http://recipes.example/drip', { ...anyHtml, timeoutMs: 50 })),
    ).toBe('timeout');

    setFetchTransport({ lookup: () => new Promise(() => {}) });
    expect(await refusal(safeFetch('http://recipes.example/', { ...anyHtml, timeoutMs: 50 }))).toBe(
      'timeout',
    );
  });

  it('uses five seconds as the timeout', async () => {
    vi.useFakeTimers();
    try {
      pages['http://recipes.example/slow'] = () => new Promise<Response>(() => {});
      const p = refusal(safeFetch('http://recipes.example/slow', anyHtml));
      await vi.advanceTimersByTimeAsync(4_900);
      let settled = false;
      void p.then(() => (settled = true));
      await vi.advanceTimersByTimeAsync(0);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(200);
      expect(await p).toBe('timeout');
    } finally {
      vi.useRealTimers();
    }
  });

  it('refuses content types it was not asked for', async () => {
    pages['http://recipes.example/page'] = html('<html>');
    expect(await refusal(fetchImage('http://recipes.example/page'))).toBe('type');
    pages['http://recipes.example/pic.svg'] = image(100, 'image/svg+xml');
    expect(await refusal(fetchImage('http://recipes.example/pic.svg'))).toBe('type');
    pages['http://recipes.example/none'] = () => new Response(new Uint8Array(10));
    expect(await refusal(fetchImage('http://recipes.example/none'))).toBe('type');
  });

  it('accepts images up to 10 MB and refuses larger ones', async () => {
    pages['http://recipes.example/ok.jpg'] = image(MAX_IMAGE_BYTES);
    expect((await fetchImage('http://recipes.example/ok.jpg')).body.byteLength).toBe(
      MAX_IMAGE_BYTES,
    );
    pages['http://recipes.example/big.jpg'] = image(MAX_IMAGE_BYTES + 1);
    expect(await refusal(fetchImage('http://recipes.example/big.jpg'))).toBe('size');
  });

  it('refuses an oversize image by its Content-Length before reading it', async () => {
    let pulled = 0;
    pages['http://recipes.example/huge.jpg'] = () =>
      new Response(
        new ReadableStream({
          pull(c) {
            pulled++;
            c.enqueue(new Uint8Array(1024));
          },
        }),
        { headers: { 'content-type': 'image/png', 'content-length': String(50 * 1024 * 1024) } },
      );
    expect(await refusal(fetchImage('http://recipes.example/huge.jpg'))).toBe('size');
    expect(pulled).toBeLessThanOrEqual(2);
  });

  it('refuses an endless image without a Content-Length once it passes the cap', async () => {
    pages['http://recipes.example/endless.jpg'] = () =>
      new Response(
        new ReadableStream({
          pull(c) {
            c.enqueue(new Uint8Array(256 * 1024));
          },
        }),
        { headers: { 'content-type': 'image/jpeg' } },
      );
    expect(await refusal(fetchImage('http://recipes.example/endless.jpg'))).toBe('size');
  });

  it('truncates rather than refuses when asked to (pages)', async () => {
    pages['http://recipes.example/long'] = html('x'.repeat(5000));
    const res = await safeFetch('http://recipes.example/long', {
      maxBytes: 1000,
      truncate: true,
      accept: () => true,
    });
    expect(res.body.byteLength).toBe(1000);
  });
});

describe('the real transport', () => {
  let server: Server;
  afterEach(() => new Promise<void>((r) => server.close(() => r())));

  it('connects to the checked address (not a fresh DNS answer) and decompresses', async () => {
    let hostHeader: string | undefined;
    server = createServer((req, res) => {
      hostHeader = req.headers.host;
      res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' });
      res.end(gzipSync('<title>Pinned</title>'));
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const { port } = server.address() as AddressInfo;
    // "never-resolves.invalid" cannot be looked up; the request still reaches
    // the pinned address, with the original Host header.
    const res = await nodeGet(
      new URL(`http://never-resolves.invalid:${port}/page`),
      { address: '127.0.0.1', family: 4 },
      AbortSignal.timeout(2000),
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('<title>Pinned</title>');
    expect(hostHeader).toBe(`never-resolves.invalid:${port}`);
  });

  it('does not follow redirects itself', async () => {
    server = createServer((_req, res) => {
      res.writeHead(302, { location: 'http://127.0.0.1/elsewhere' });
      res.end();
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const { port } = server.address() as AddressInfo;
    const res = await nodeGet(
      new URL(`http://x.invalid:${port}/`),
      { address: '127.0.0.1', family: 4 },
      AbortSignal.timeout(2000),
    );
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('http://127.0.0.1/elsewhere');
  });
});

describe('parsePreview', () => {
  const page = new URL('https://recipes.example/2010/01/soup/');

  it('reads og:title and og:image', () => {
    const p = parsePreview(
      `<html><head><title>Ignored | Site</title>
        <meta property="og:title" content="Black bean soup + toasted cumin seed crema">
        <meta property="og:image" content="https://cdn.example/soup.jpg" />
      </head></html>`,
      page,
    );
    expect(p).toEqual({
      title: 'Black bean soup + toasted cumin seed crema',
      imageUrl: 'https://cdn.example/soup.jpg',
      recipe: null,
    });
  });

  it('falls back to <title> and twitter:image, in any attribute order and quoting', () => {
    const p = parsePreview(
      `<head><TITLE>
          Classic  Risotto &amp; Peas &#8211; Serious&nbsp;Eats
        </TITLE>
        <meta content='/img/risotto.jpg' name='twitter:image'>
      </head>`,
      page,
    );
    expect(p).toEqual({
      title: 'Classic Risotto & Peas – Serious Eats',
      imageUrl: 'https://recipes.example/img/risotto.jpg',
      recipe: null,
    });
  });

  it('names the dish from its recipe data before the page title', () => {
    const p = parsePreview(
      `<meta property="og:title" content="The Food Lab's Weeknight Chicken Tikka Masala">
       <script type="application/ld+json">{"@type": "Recipe", "name": "Chicken Tikka Masala Recipe",
         "recipeIngredient": ["1 chicken"]}</script>`,
      page,
    );
    expect(p.title).toBe('Chicken Tikka Masala');
  });

  it('takes the name from the recipe data that gives the recipe', () => {
    const p = parsePreview(
      `<script type="application/ld+json">{"@type": "Recipe", "name": "Partial",
         "recipeIngredient": ["1 egg"]}</script>
       <div itemscope itemtype="https://schema.org/Recipe"><h1 itemprop="name">Whole <em>egg</em></h1>
         <span itemprop="recipeIngredient">1 egg</span>
         <p itemprop="recipeInstructions">Boil.</p></div>`,
      page,
    );
    expect(p.title).toBe('Whole egg');
  });

  it('falls back to the page title when the recipe data has no name, or there is none', () => {
    const recipe = '{"@type": "Recipe", "recipeIngredient": ["1 egg"]}';
    const html = `<title>Boiled egg | Eggs</title><script type="application/ld+json">${recipe}</script>`;
    expect(parsePreview(html, page).title).toBe('Boiled egg');
    expect(parsePreview('<title>Boiled egg | Eggs</title>', page).title).toBe('Boiled egg');
  });

  it('resolves relative image URLs against the page, or its <base>', () => {
    expect(parsePreview('<meta property="og:image" content="pic.jpg">', page).imageUrl).toBe(
      'https://recipes.example/2010/01/soup/pic.jpg',
    );
    expect(
      parsePreview('<meta property="og:image" content="//cdn.example/a.jpg?x=1&amp;y=2">', page)
        .imageUrl,
    ).toBe('https://cdn.example/a.jpg?x=1&y=2');
    expect(
      parsePreview(
        '<base href="https://static.example/assets/"><meta property="og:image" content="b.jpg">',
        page,
      ).imageUrl,
    ).toBe('https://static.example/assets/b.jpg');
  });

  it('gives nulls for a page without them, and ignores unusable images', () => {
    expect(parsePreview('<html><body>Hello</body></html>', page)).toEqual({
      title: null,
      imageUrl: null,
      recipe: null,
    });
    expect(
      parsePreview(
        '<title>  </title><meta property="og:image" content="javascript:alert(1)">',
        page,
      ),
    ).toEqual({ title: null, imageUrl: null, recipe: null });
  });

  it('ignores tags inside comments and scripts, and keeps the first of each', () => {
    const p = parsePreview(
      `<!-- <meta property="og:title" content="Commented"> -->
       <script>var s = '<meta property="og:title" content="Scripted">';</script>
       <meta property="og:title" content="Real">
       <meta property="og:title" content="Second">
       <meta property="og:image" content="">
       <meta property="og:image:secure_url" content="https://cdn.example/secure.jpg">`,
      page,
    );
    expect(p).toEqual({
      title: 'Real',
      imageUrl: 'https://cdn.example/secure.jpg',
      recipe: null,
    });
  });

  it('copes with ">" inside attribute values', () => {
    const p = parsePreview('<meta property="og:title" content="A > B">', page);
    expect(p.title).toBe('A > B');
  });
  it('reads the recipe from JSON-LD, wherever the script is', () => {
    const p = parsePreview(
      `<head><meta property="og:title" content="Soup">
        <script type="application/ld+json">{"@type": "WebSite", "name": "Recipes"}</script>
      </head><body><p>Soup</p>
        <script type='application/ld+json'>
          {"@context": "https://schema.org", "@graph": [{"@type": "Recipe",
            "recipeYield": ["4", "4 servings"],
            "recipeIngredient": ["1 pound beans", "1 onion"],
            "recipeInstructions": [{"@type": "HowToStep", "text": "Soak &amp; drain."}]}]}
        </script></body>`,
      page,
    );
    expect(p.title).toBe('Soup');
    expect(recipeToText(p.recipe!)).toBe(
      'Serves 4\n\nIngredients\n- 1 pound beans\n- 1 onion\n\nSteps\n1. Soak & drain.',
    );
  });

  it('reads JSON-LD with raw line breaks in strings, and skips unreadable blocks', () => {
    const p = parsePreview(
      `<script type="application/ld+json">{ not json </script>
       <script type="application/ld+json">{"@type": "Recipe",
         "recipeInstructions": "Soak.
Drain."}</script>`,
      page,
    );
    expect(recipeToText(p.recipe!)).toBe('Steps\n1. Soak. Drain.');
  });

  it("keeps the recipe data's other properties, references to other blocks resolved", () => {
    const p = parsePreview(
      `<script type="application/ld+json">{"@type": "Person", "@id": "#me", "name": "Deb"}</script>
       <script type="application/ld+json">{"@type": "Recipe", "name": "Soup",
         "author": {"@id": "#me"}, "prepTime": "PT10M",
         "review": [{"@type": "Review", "reviewBody": "Yum"}],
         "recipeIngredient": ["1 egg"]}</script>`,
      page,
    );
    expect(recipeExtras(p.recipe!)).toEqual({
      name: 'Soup',
      author: { '@type': 'Person', '@id': '#me', name: 'Deb' },
      prepTime: 'PT10M',
    });
    expect(LinkPreview.parse(p)).toEqual(p);
  });

  it("keeps microdata's other properties too, and only the name from h-recipe", () => {
    const micro = parsePreview(
      `<div itemscope itemtype="https://schema.org/Recipe"><h1 itemprop="name">Soup</h1>
         <meta itemprop="totalTime" content="PT1H"><li itemprop="recipeIngredient">1 egg</li>
         <div itemprop="review" itemscope itemtype="https://schema.org/Review">Yum</div></div>`,
      page,
    );
    expect(recipeExtras(micro.recipe!)).toEqual({ name: 'Soup', totalTime: 'PT1H' });
    const mf = parsePreview(
      `<div class="h-recipe"><h1 class="p-name">Soup</h1><p class="p-duration">1 hour</p>
         <li class="p-ingredient">1 egg</li></div>`,
      page,
    );
    expect(recipeExtras(mf.recipe!)).toEqual({ name: 'Soup' });
  });

  it('ignores recipes in comments and in scripts of other types', () => {
    const recipe = '{"@type": "Recipe", "recipeIngredient": ["1 egg"]}';
    const p = parsePreview(
      `<!-- <script type="application/ld+json">${recipe}</script> -->
       <script type="text/plain">${recipe}</script>
       <script>var r = ${recipe};</script>`,
      page,
    );
    expect(p.recipe).toBeNull();
  });
});

describe('fetchLinkPreview', () => {
  it('reads the final page after redirects and resolves its relative image', async () => {
    pages['http://recipes.example/short'] = redirect('https://recipes.example/2013/galette/');
    pages['https://recipes.example/2013/galette/'] = html(
      '<meta property="og:title" content="Galette"><meta property="og:image" content="../g.jpg">',
    );
    expect(await fetchLinkPreview('http://recipes.example/short')).toEqual({
      title: 'Galette',
      imageUrl: 'https://recipes.example/2013/g.jpg',
      recipe: null,
    });
  });

  it('decodes the page in its declared charset', async () => {
    const latin1 = new Uint8Array(Buffer.from('<title>Crème brûle</title>', 'latin1'));
    pages['http://recipes.example/fr'] = () =>
      new Response(latin1, { headers: { 'content-type': 'text/html; charset=ISO-8859-1' } });
    expect((await fetchLinkPreview('http://recipes.example/fr')).title).toBe('Crème brûle');
  });

  it('gives nulls, never an error, for anything unreadable', async () => {
    dns['home.example'] = ['10.0.0.2'];
    pages['http://recipes.example/pic'] = image();
    pages['http://recipes.example/err'] = () => {
      throw new Error('connection reset');
    };
    const none = { title: null, imageUrl: null, recipe: null };
    for (const url of [
      'http://home.example/',
      'http://127.0.0.1:8787/',
      'http://recipes.example/missing',
      'http://recipes.example/pic',
      'http://recipes.example/err',
      'http://nowhere.example/',
      'ftp://recipes.example/',
    ]) {
      expect(await fetchLinkPreview(url)).toEqual(none);
    }
  });
});

describe('the canned recipe pages used end to end', () => {
  it('read back as the fake Api answers them', async () => {
    useCannedFetch();
    for (const [url, canned] of Object.entries(fixtureLinkPreviews)) {
      expect(await fetchLinkPreview(url)).toEqual({
        title: canned.title,
        imageUrl: canned.imageUrl,
        recipe: canned.recipe && recipeFromJsonLd(canned.recipe),
      });
    }
    const cheesecake = await fetchLinkPreview(
      'https://smittenkitchen.com/2010/04/new-york-cheesecake/',
    );
    expect(recipeToText(cheesecake.recipe!)).toContain(
      'Steps\nCrust\n1. Mix the crumbs and butter.',
    );
  });
});

describe('POST /api/link-preview', () => {
  let t: TestServer;
  afterEach(() => t?.cleanup());

  it('returns the preview', async () => {
    t = await createTestServer();
    pages['https://recipes.example/soup'] = html(
      '<meta property="og:title" content="Soup"><meta property="og:image" content="/soup.jpg">',
    );
    const res = await t.api('POST', '/link-preview', { url: 'https://recipes.example/soup' });
    expect(res.status).toBe(200);
    expect(LinkPreview.parse(res.body)).toEqual({
      title: 'Soup',
      imageUrl: 'https://recipes.example/soup.jpg',
      recipe: null,
    });
  });

  it('answers nulls for an unreadable or refused page', async () => {
    t = await createTestServer();
    for (const url of ['https://recipes.example/missing', 'http://192.168.1.1/']) {
      const res = await t.api('POST', '/link-preview', { url });
      expect(res.status).toBe(200);
      expect(LinkPreview.parse(res.body)).toEqual({
        title: null,
        imageUrl: null,
        recipe: null,
      });
    }
  });

  it('refuses a body that is not a URL', async () => {
    t = await createTestServer();
    for (const body of [{ url: 'not a url' }, {}, { url: 42 }]) {
      const res = await t.api('POST', '/link-preview', body);
      expect(res.status).toBe(400);
      expect(ErrorBody.parse(res.body).error.code).toBe('invalid');
    }
    expect(gets).toEqual([]);
  });
});

describe('dishName', () => {
  const host = 'www.seriouseats.com';

  it('drops anything after " | "', () => {
    expect(dishName('Chili | Mains | Serious Eats', null, host)).toBe('Chili');
    expect(dishName('| Chili', null, host)).toBe('| Chili');
  });

  it('drops a site name after a dash or colon, from og:site_name or the host', () => {
    expect(
      dishName('Chocolate Chip Cookies Recipe - NYT Cooking', 'NYT Cooking', 'cooking.nytimes.com'),
    ).toBe('Chocolate Chip Cookies');
    expect(dishName('new york cheesecake – smitten kitchen', null, 'smittenkitchen.com')).toBe(
      'new york cheesecake',
    );
    expect(dishName('Classic Risotto & Peas — Serious Eats', null, host)).toBe(
      'Classic Risotto & Peas',
    );
    expect(dishName('Chili: Serious Eats', null, host)).toBe('Chili');
  });

  it('keeps a dash or colon that is part of the name', () => {
    expect(dishName('Pasta e fagioli - the easy way', null, host)).toBe(
      'Pasta e fagioli - the easy way',
    );
    expect(dishName('Soup: Black Bean', 'NYT Cooking', host)).toBe('Soup: Black Bean');
  });

  it('drops "Recipe" at either end, but not inside a word or the name', () => {
    expect(dishName('Classic Risotto Recipe', null, host)).toBe('Classic Risotto');
    expect(dishName('Easy Weeknight Tacos recipes', null, host)).toBe('Easy Weeknight Tacos');
    expect(dishName('Shakshuka (Recipe)', null, host)).toBe('Shakshuka');
    expect(dishName('Recipe: Black Bean Soup', null, host)).toBe('Black Bean Soup');
    expect(dishName('Recipe for Disaster Cake', null, host)).toBe('Recipe for Disaster Cake');
    expect(dishName("Grandma's Recipe Meatloaf", null, host)).toBe("Grandma's Recipe Meatloaf");
    expect(dishName('Prerecipe', null, host)).toBe('Prerecipe');
    expect(dishName('Recipe', null, host)).toBe('Recipe');
  });

  it('rewrites nothing else', () => {
    expect(dishName('The Best Chili', null, host)).toBe('The Best Chili');
  });
});
