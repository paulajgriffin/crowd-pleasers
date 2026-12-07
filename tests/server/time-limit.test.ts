/**
 * The time limit on reading what was fetched (design section 9, Link preview):
 * text built to be slow to read cannot hold up the server.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { FetchRefused, setFetchTransport } from '../../src/server/fetch-guard';
import { parsePreview } from '../../src/server/link-preview';
import { parseRobots, robotsChecker } from '../../src/server/robots';
import { READ_LIMIT_MS, timeLimited } from '../../src/server/time-limit';
import { LinkPreview } from '../../src/shared/types';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => {
  setFetchTransport(null);
  t?.cleanup();
});

const PAGE = new URL('https://recipes.example/slow');

/** Pages that take minutes to hours to read without a limit. */
const slowPages = {
  'script tags that never close': '<script '.repeat(30_000),
  'microdata that never closes':
    '<div itemscope itemtype="https://schema.org/Recipe">' + '<span itemprop="x" '.repeat(30_000),
};

const elapsed = (run: () => unknown): number => {
  const start = performance.now();
  try {
    run();
  } catch {
    // Timed separately from what it throws.
  }
  return performance.now() - start;
};

describe('timeLimited', () => {
  it('gives back what the function returns, and throws what it throws', () => {
    expect(timeLimited(() => 42)).toBe(42);
    const preview = timeLimited(() => parsePreview('<title>Lemon pasta</title>', PAGE));
    expect(preview.title).toBe('Lemon pasta');
    class Odd extends Error {}
    expect(() =>
      timeLimited(() => {
        throw new Odd('mine');
      }),
    ).toThrow(Odd);
  });

  it.each(Object.entries(slowPages))('stops reading a page of %s', (_name, html) => {
    let caught: unknown;
    const ms = elapsed(() => {
      try {
        timeLimited(() => parsePreview(html, PAGE), 150);
      } catch (e) {
        caught = e;
        throw e;
      }
    });
    expect(caught).toBeInstanceOf(FetchRefused);
    expect((caught as FetchRefused).reason).toBe('timeout');
    expect(ms).toBeLessThan(1_500);
    // And reads the next page as usual.
    expect(timeLimited(() => parsePreview('<title>Next</title>', PAGE)).title).toBe('Next');
  });

  it('reads a full-size ordinary page well inside the limit', () => {
    const block =
      '<div class="x"><p>Text about pasta <a href="/x">link</a></p>' +
      '<script>var a = 1 < 2;</script><!-- note --><li itemprop="recipeIngredient">2 cups flour</li></div>';
    const html = `<title>Lemon pasta</title>${block.repeat(12_000)}`.slice(0, 2 * 1024 * 1024);
    const ms = elapsed(() => expect(parsePreview(html, PAGE).title).toBe('Lemon pasta'));
    expect(ms).toBeLessThan(READ_LIMIT_MS / 4);
  });
});

describe('a page built to be slow', () => {
  it('gives an empty link preview, and the server goes on answering', async () => {
    t = await createTestServer();
    setFetchTransport({
      lookup: async () => [{ address: '93.184.216.34', family: 4 }],
      get: async () =>
        new Response(slowPages['script tags that never close'], {
          headers: { 'content-type': 'text/html' },
        }),
    });
    const start = performance.now();
    const res = await t.api('POST', '/link-preview', { url: PAGE.href });
    expect(performance.now() - start).toBeLessThan(READ_LIMIT_MS + 1_500);
    expect(res.status).toBe(200);
    expect(LinkPreview.parse(res.body)).toEqual({ title: null, imageUrl: null, recipe: null });
    expect((await t.api('GET', '/bootstrap')).status).toBe(200);
  });
});

describe('a robots.txt rule built to be slow', () => {
  it('counts as a refusal', async () => {
    const policy = parseRobots(`User-agent: *\nDisallow: /${'a*'.repeat(40)}b`);
    const allows = robotsChecker(async () => policy);
    const start = performance.now();
    expect(await allows(`https://recipes.example/${'a'.repeat(60)}`)).toBe(false);
    expect(performance.now() - start).toBeLessThan(READ_LIMIT_MS + 1_500);
    // An ordinary rule still answers.
    const plain = robotsChecker(async () => parseRobots('User-agent: *\nDisallow: /private'));
    expect(await plain('https://recipes.example/recipes/1')).toBe(true);
    expect(await plain('https://recipes.example/private/1')).toBe(false);
  });
});
