/** robots.txt for the server's own reads (design section 9, Recipe feeds). */
import { afterEach, describe, expect, it } from 'vitest';
import { setFetchTransport } from '../../src/server/fetch-guard';
import { fetchRobots, parseRobots, robotsChecker } from '../../src/server/robots';

afterEach(() => setFetchTransport(null));

describe('parseRobots', () => {
  it('uses the group that names us, else the * group, else allows everything', () => {
    const file = [
      'User-agent: *',
      'Disallow: /',
      '',
      'User-agent: Googlebot',
      'User-agent: CrowdPleasers  # us',
      'Disallow: /private/',
    ].join('\n');
    const ours = parseRobots(file);
    expect(ours('/recipe/pie')).toBe(true);
    expect(ours('/private/pie')).toBe(false);

    const star = parseRobots('User-agent: *\nDisallow: /');
    expect(star('/recipe/pie')).toBe(false);
    // robots.txt itself is always allowed.
    expect(star('/robots.txt')).toBe(true);

    const other = parseRobots('User-agent: Googlebot\nDisallow: /');
    expect(other('/recipe/pie')).toBe(true);
    expect(parseRobots('')('/anything')).toBe(true);
  });

  it('takes the longest matching rule, Allow on a tie, with * and $', () => {
    const p = parseRobots(
      [
        'user-agent: *',
        'disallow: /recipes/',
        'allow: /recipes/free/',
        'disallow: /*.pdf$',
        'disallow: /tie',
        'allow: /tie',
        'disallow:',
      ].join('\n'),
    );
    expect(p('/recipes/pie')).toBe(false);
    expect(p('/recipes/free/pie')).toBe(true);
    expect(p('/menus/card.pdf')).toBe(false);
    expect(p('/menus/card.pdf?x=1')).toBe(true);
    expect(p('/tie')).toBe(true);
    expect(p('/elsewhere')).toBe(true);
  });

  it('merges groups for the same agent and ignores sitemaps between rules', () => {
    const p = parseRobots(
      'User-agent: *\nDisallow: /a\nSitemap: https://x.example/s.xml\nDisallow: /b\n\nUser-agent: *\nDisallow: /c',
    );
    expect([p('/a'), p('/b'), p('/c'), p('/d')]).toEqual([false, false, false, true]);
  });
});

describe('fetchRobots', () => {
  function serve(handler: () => Response) {
    setFetchTransport({
      async lookup() {
        return [{ address: '93.184.216.34', family: 4 }];
      },
      async get() {
        return handler();
      },
    });
  }

  it('allows everything when there is no file, and nothing when it cannot be read', async () => {
    serve(() => new Response('gone', { status: 404 }));
    expect((await fetchRobots('https://x.example'))('/pie')).toBe(true);
    serve(() => new Response('busy', { status: 503 }));
    expect((await fetchRobots('https://x.example'))('/pie')).toBe(false);
    serve(() => {
      throw new Error('connection reset');
    });
    expect((await fetchRobots('https://x.example'))('/pie')).toBe(false);
  });

  it('reads the file once per site in a run', async () => {
    const origins: string[] = [];
    const allows = robotsChecker(async (origin) => {
      origins.push(origin);
      return parseRobots('User-agent: *\nDisallow: /private');
    });
    expect(await allows('https://x.example/pie')).toBe(true);
    expect(await allows('https://x.example/private/pie')).toBe(false);
    expect(await allows('https://y.example/private')).toBe(false);
    expect(await allows('not a url')).toBe(false);
    expect(origins).toEqual(['https://x.example', 'https://y.example']);
  });
});
