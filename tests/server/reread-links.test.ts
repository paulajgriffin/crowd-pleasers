/**
 * Reading old links again (design section 5, Dish details): which dishes,
 * what a page gives them, and how gently the pages are asked for.
 */
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { recipeFromText } from '../../src/shared/recipe';
import type { LinkPreview, Recipe } from '../../src/shared/types';
import { dish } from '../../src/server/db/schema';
import { FetchRefused } from '../../src/server/fetch-guard';
import {
  SITE_GAP_MS,
  applyPage,
  candidates,
  estimateMs,
  rereadLinks,
  withPageProperties,
  type Candidate,
  type Outcome,
  type RereadDeps,
} from '../../src/server/reread-links';
import { allowAll, parseRobots } from '../../src/server/robots';
import { createTestServer, type TestServer } from '../helpers/server';

const base = { '@context': 'https://schema.org', '@type': 'Recipe' } as const;
const text = recipeFromText('Serves 2\n\nIngredients\n- 2 eggs\n\nSteps\n1. Fry them.')!;
/** A page's recipe, with the properties pages carry. */
const page = {
  ...base,
  name: 'Fried eggs',
  recipeIngredient: ['3 eggs'],
  recipeCategory: 'Breakfast',
  totalTime: 'PT10M',
  author: { '@type': 'Person', name: 'A. Cook' },
  nutrition: { calories: '180 kcal' },
} as Recipe;

const row = (id: string, linkUrl: string | null, recipe: Recipe | null = text) => ({
  id,
  name: id,
  linkUrl,
  recipe,
});

describe('which dishes', () => {
  it('takes dishes with a web link and none of a page’s other properties', () => {
    const list = candidates(
      [
        row('typed', null),
        row('old', 'https://www.site.test/old'),
        row('no-text', 'https://site.test/no-text', null),
        row('details-by-hand', 'https://site.test/by-hand', { ...text, recipeCategory: 'Side' }),
        row('imported', 'https://site.test/new', { ...text, name: 'Imported' }),
        row('not-a-link', 'javascript:alert(1)'),
      ],
      {},
    );
    expect(list.map((c) => c.id)).toEqual(['details-by-hand', 'no-text', 'old']);
    expect(list.every((c) => c.site === 'site.test')).toBe(true);
  });

  it('lets the sites take turns', () => {
    const list = candidates(
      [
        row('a1', 'https://a.test/1'),
        row('a2', 'https://a.test/2'),
        row('a3', 'https://a.test/3'),
        row('b1', 'https://b.test/1'),
        row('c1', 'https://c.test/1'),
      ],
      {},
    );
    expect(list.map((c) => c.id)).toEqual(['a1', 'b1', 'c1', 'a2', 'a3']);
    expect(candidates([row('a1', 'https://a.test/1')], {}, { site: 'www.B.test' })).toEqual([]);
    expect(list.slice(0, 2)).toEqual(
      candidates(
        [
          row('a1', 'https://a.test/1'),
          row('a2', 'https://a.test/2'),
          row('b1', 'https://b.test/1'),
        ],
        {},
        { limit: 2 },
      ),
    );
  });

  it('never reads a page twice, unless its site turned it away or --retry asks', () => {
    const tried = (outcome: Outcome) => ({ url: 'https://a.test/1', at: 'then', outcome });
    const dishes = [row('a1', 'https://a.test/1')];
    for (const final of ['filled', 'nothing', 'gone'] as const) {
      expect(candidates(dishes, { a1: tried(final) }, { retry: true })).toEqual([]);
    }
    for (const retried of ['failed', 'robots'] as const) {
      expect(candidates(dishes, { a1: tried(retried) })).toEqual([]);
      expect(candidates(dishes, { a1: tried(retried) }, { retry: true })).toHaveLength(1);
    }
    expect(candidates(dishes, { a1: tried('turned-away') })).toHaveLength(1);
    // A new link on the dish is a page not yet read.
    expect(candidates([row('a1', 'https://a.test/other')], { a1: tried('filled') })).toHaveLength(
      1,
    );
  });

  it('estimates the time from the busiest site', () => {
    const list = candidates(
      [row('a1', 'https://a.test/1'), row('a2', 'https://a.test/2'), row('b1', 'https://b.test/1')],
      {},
    );
    expect(estimateMs(list)).toBeGreaterThan(2 * SITE_GAP_MS);
    expect(estimateMs(list)).toBeLessThan(4 * SITE_GAP_MS);
  });
});

describe('what a page gives a dish', () => {
  it('adds the details and other properties, and leaves the recipe text alone', () => {
    const { recipe, gained } = withPageProperties(text, page);
    expect(recipe).toEqual({
      ...text,
      name: 'Fried eggs',
      nutrition: { calories: '180 kcal' },
      recipeCategory: 'Breakfast',
      totalTime: 'PT10M',
      author: { '@type': 'Person', name: 'A. Cook' },
    });
    expect(gained).toEqual(['course', 'total time', 'author', 'other properties']);
  });

  it('never replaces a detail the dish has', () => {
    const mine = { ...text, recipeCategory: 'Main', totalTime: 'PT5M' } as Recipe;
    const { recipe, gained } = withPageProperties(mine, page);
    expect(recipe).toMatchObject({ recipeCategory: 'Main', totalTime: 'PT5M' });
    expect(gained).toEqual(['author', 'other properties']);
  });

  it('gives a dish without recipe text the details alone', () => {
    const { recipe, gained } = withPageProperties(null, page);
    expect(recipe).toEqual({
      ...base,
      recipeCategory: 'Breakfast',
      totalTime: 'PT10M',
      author: { '@type': 'Person', name: 'A. Cook' },
    });
    expect(gained).toEqual(['course', 'total time', 'author']);
  });

  it('gains nothing from a page with nothing the dish lacks', () => {
    const bare = { ...base, recipeIngredient: ['3 eggs'] } as Recipe;
    expect(withPageProperties(null, bare)).toEqual({ recipe: null, gained: [] });
    expect(withPageProperties(text, bare)).toEqual({ recipe: text, gained: [] });
  });
});

describe('writing it', () => {
  let t: TestServer;
  afterEach(() => t?.cleanup());

  it('reads the dish again first, and leaves one that changed meanwhile', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'Eggs', linkUrl: 'https://a.test/eggs', recipe: text });
    const c: Candidate = { id: d.id, name: d.name, url: 'https://a.test/eggs', site: 'a.test' };
    const stored = () => t.db.select().from(dish).where(eq(dish.id, d.id)).get()!;

    expect(applyPage(t.db, c, page, '2026-12-09T10:00:00.000Z')).toContain('author');
    expect(stored().recipe).toMatchObject({ recipeIngredient: ['2 eggs'], totalTime: 'PT10M' });
    expect(stored().updatedAt).toBe('2026-12-09T10:00:00.000Z');

    // It has a page's properties now, as after an import: not written again.
    expect(applyPage(t.db, c, page, 'later')).toBeNull();
    // Nor is a dish whose link is another one now, or that is gone.
    expect(applyPage(t.db, { ...c, url: 'https://a.test/other' }, page, 'later')).toBeNull();
    expect(applyPage(t.db, { ...c, id: 'gone' }, page, 'later')).toBeNull();
    expect(stored().updatedAt).toBe('2026-12-09T10:00:00.000Z');
  });
});

describe('going gently', () => {
  const found: LinkPreview = { title: 'Fried eggs', imageUrl: null, recipe: page };
  const at = (id: string, url: string): Candidate => ({
    id,
    name: id,
    url,
    site: new URL(url).hostname,
  });

  /** A run on a clock that only moves when the run sleeps, recording every request. */
  function run(list: Candidate[], over: Partial<RereadDeps> = {}) {
    let clock = 0;
    const requests: { at: number; url: string }[] = [];
    const outcomes: Record<string, Outcome> = {};
    const ask = (url: string) => requests.push({ at: clock, url });
    const deps: RereadDeps = {
      readPage: async (url) => {
        ask(url);
        return found;
      },
      fetchRobots: async (origin) => {
        ask(`${origin}/robots.txt`);
        return allowAll;
      },
      apply: () => ['author'],
      record: (c, outcome) => {
        outcomes[c.id] = outcome;
      },
      sleep: async (ms) => {
        clock += ms;
      },
      now: () => clock,
      random: () => 0,
      ...over,
    };
    const wrapped: RereadDeps = {
      ...deps,
      readPage: over.readPage
        ? async (url) => {
            ask(url);
            return over.readPage!(url);
          }
        : deps.readPage,
    };
    return rereadLinks(list, wrapped).then((summary) => ({ summary, requests, outcomes }));
  }

  it('leaves a gap between any two requests to one site, robots.txt included', async () => {
    const list = [
      at('a1', 'https://a.test/1'),
      at('b1', 'https://b.test/1'),
      at('a2', 'https://a.test/2'),
      at('a3', 'https://a.test/3'),
    ];
    const { summary, requests, outcomes } = await run(list);
    expect(summary.counts.filled).toBe(4);
    expect(Object.keys(outcomes).sort()).toEqual(['a1', 'a2', 'a3', 'b1']);
    for (const site of ['a.test', 'b.test']) {
      const times = requests.filter((r) => new URL(r.url).hostname === site).map((r) => r.at);
      expect(times.length).toBe(site === 'a.test' ? 4 : 2);
      for (let i = 1; i < times.length; i++) {
        expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(SITE_GAP_MS);
      }
    }
    // robots.txt is read once for each site, before any of its pages.
    expect(requests.filter((r) => r.url.endsWith('/robots.txt')).map((r) => r.url)).toEqual([
      'https://a.test/robots.txt',
      'https://b.test/robots.txt',
    ]);
    expect(requests.findIndex((r) => r.url === 'https://a.test/robots.txt')).toBeLessThan(
      requests.findIndex((r) => r.url === 'https://a.test/1'),
    );
    // The sites' gaps overlap: four pages on two sites take three gaps, not seven.
    expect(requests.at(-1)!.at).toBe(3 * SITE_GAP_MS);
  });

  it('adds up to the jitter to each gap', async () => {
    const list = [at('a1', 'https://a.test/1'), at('a2', 'https://a.test/2')];
    const { requests } = await run(list, { random: () => 0.5, jitterMs: 10_000 });
    expect(requests.map((r) => r.at)).toEqual([0, SITE_GAP_MS + 5_000, 2 * (SITE_GAP_MS + 5_000)]);
  });

  it('does not ask for a page robots.txt keeps robots out of', async () => {
    const list = [at('a1', 'https://a.test/private/1'), at('a2', 'https://a.test/2')];
    const { summary, requests, outcomes } = await run(list, {
      fetchRobots: async () => parseRobots('User-agent: *\nDisallow: /private/'),
    });
    expect(outcomes).toEqual({ a1: 'robots', a2: 'filled' });
    expect(requests.map((r) => r.url)).toEqual(['https://a.test/2']);
    expect(summary.counts.robots).toBe(1);
  });

  it('leaves a site alone once it says to slow down, and tries nothing twice', async () => {
    const list = [
      at('a1', 'https://a.test/1'),
      at('b1', 'https://b.test/1'),
      at('a2', 'https://a.test/2'),
      at('a3', 'https://a.test/3'),
    ];
    const { summary, requests, outcomes } = await run(list, {
      readPage: async (url) => {
        if (url.startsWith('https://a.test/')) throw new FetchRefused('status', '429', 429);
        return found;
      },
    });
    expect(outcomes).toEqual({ a1: 'turned-away', b1: 'filled' });
    expect(summary.left.map((c) => c.id)).toEqual(['a2', 'a3']);
    expect(summary.stopped.get('a.test')).toBe('answered 429');
    expect(
      requests.filter((r) => r.url.startsWith('https://a.test/') && !r.url.endsWith('.txt')),
    ).toHaveLength(1);
  });

  it('stops asking a site that fails twice running', async () => {
    const list = ['1', '2', '3'].map((n) => at(`a${n}`, `https://a.test/${n}`));
    const { summary, outcomes } = await run(list, {
      readPage: async () => {
        throw new FetchRefused('timeout');
      },
    });
    expect(outcomes).toEqual({ a1: 'failed', a2: 'failed' });
    expect(summary.left.map((c) => c.id)).toEqual(['a3']);
  });

  it('tells a page with no recipe data, and a dish that changed, from one filled in', async () => {
    const list = [at('a1', 'https://a.test/1'), at('b1', 'https://b.test/1')];
    const { outcomes } = await run(list, {
      readPage: async (url) =>
        url.startsWith('https://a.test/') ? { ...found, recipe: null } : found,
      apply: () => null,
    });
    expect(outcomes).toEqual({ a1: 'nothing', b1: 'gone' });
  });
});
