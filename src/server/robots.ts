/**
 * robots.txt, for the reads the server makes on its own (design section 9,
 * Recipe feeds): Discover's feeds and the pages it reads in advance. Reads a
 * person asks for (a pasted link, a Save) are like opening the page in a
 * browser and do not check it.
 *
 * Follows RFC 9309, by hand like the rest of the server's parsing:
 *
 *  - The group for our product token (`CrowdPleasers`, from the user agent in
 *    fetch-guard.ts) applies; without one, the `*` group; without either,
 *    everything is allowed. Groups naming the same agent are merged.
 *  - The longest matching rule wins, `Allow` on a tie. `*` matches any run of
 *    characters and a trailing `$` anchors the end. `/robots.txt` itself is
 *    always allowed.
 *  - A missing file (any 4xx) allows everything; a file that cannot be read
 *    (5xx, a refused or failed fetch) disallows everything, for this run.
 */
import { FetchRefused, safeFetch } from './fetch-guard';
import { decodeBody } from './link-preview';
import { timeLimited } from './time-limit';

/** Our product token, lower-cased, as robots.txt names us. */
export const ROBOTS_AGENT = 'crowdpleasers';
/** RFC 9309 asks crawlers to read at least this much. */
export const MAX_ROBOTS_BYTES = 500 * 1024;

interface Rule {
  allow: boolean;
  pattern: string;
}

/** Whether a path (with its query) may be read, by the rules of a robots.txt. */
export type RobotsPolicy = (pathAndQuery: string) => boolean;

export const allowAll: RobotsPolicy = () => true;
export const disallowAll: RobotsPolicy = (path) => path === '/robots.txt';

/** Does `pattern` (with `*` and a trailing `$`) match the start of `path`? */
function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const re = body
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${re}${anchored ? '$' : ''}`).test(path);
}

/** The policy a robots.txt file sets for our product token. */
export function parseRobots(text: string, agent = ROBOTS_AGENT): RobotsPolicy {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  let lastWasAgent = false;

  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (key === 'allow' || key === 'disallow') {
      lastWasAgent = false;
      // An empty Disallow allows everything, so it adds no rule.
      if (current && value) current.rules.push({ allow: key === 'allow', pattern: value });
    } else {
      // Sitemap and other lines end neither a group nor its agent list.
    }
  }

  const ours = groups.filter((g) => g.agents.includes(agent));
  const chosen = ours.length ? ours : groups.filter((g) => g.agents.includes('*'));
  const rules = chosen.flatMap((g) => g.rules);
  if (rules.length === 0) return allowAll;

  return (path) => {
    if (path === '/robots.txt') return true;
    let best: Rule | null = null;
    for (const rule of rules) {
      if (!matches(rule.pattern, path)) continue;
      const longer = !best || rule.pattern.length > best.pattern.length;
      const tieAllow = best && rule.pattern.length === best.pattern.length && rule.allow;
      if (longer || tieAllow) best = rule;
    }
    return best ? best.allow : true;
  };
}

/** Fetch and read a site's robots.txt (`origin` like "https://example.com"). */
export async function fetchRobots(origin: string): Promise<RobotsPolicy> {
  try {
    const res = await safeFetch(`${origin}/robots.txt`, {
      maxBytes: MAX_ROBOTS_BYTES,
      truncate: true,
      accept: () => true,
    });
    return parseRobots(decodeBody(res.body, res.charset));
  } catch (e) {
    const status = e instanceof FetchRefused ? e.status : undefined;
    if (status !== undefined && status >= 400 && status < 500) return allowAll;
    return disallowAll;
  }
}

/**
 * The robots.txt checks of one run: each site's file is read once, the first
 * time one of its URLs is checked.
 */
export function robotsChecker(fetch: (origin: string) => Promise<RobotsPolicy> = fetchRobots) {
  const bySite = new Map<string, Promise<RobotsPolicy>>();
  return async function allows(url: string): Promise<boolean> {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return false;
    }
    let policy = bySite.get(parsed.origin);
    if (!policy) {
      policy = fetch(parsed.origin);
      bySite.set(parsed.origin, policy);
    }
    const rules = await policy;
    try {
      // A rule's `*`s become a pattern, which a file can make slow to match.
      return timeLimited(() => rules(parsed.pathname + parsed.search));
    } catch {
      return false;
    }
  };
}
