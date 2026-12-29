/**
 * The product rules from design sections 5 and 7, as pure functions on rows.
 * The fake Api and the server both call these, so they cannot disagree.
 */
import { addDays } from './dates';
import { hasRecipeText } from './recipe';
import type {
  CookRow,
  CookStats,
  DishRow,
  DishStats,
  ErrorCode,
  FeedbackRow,
  IdeaShelfKey,
  IsoDate,
  NoteKind,
  PersonAverage,
  PersonRow,
  PhotoRow,
} from './types';

// ---------------------------------------------------------------------------
// Numbers

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Mean to one decimal, or null for no values. */
export function mean1(values: number[]): number | null {
  if (values.length === 0) return null;
  return round1(values.reduce((a, b) => a + b, 0) / values.length);
}

// ---------------------------------------------------------------------------
// Feedback and activity

type FeedbackFields = Pick<FeedbackRow, 'stars' | 'comment' | 'madeIt'>;

/** A feedback row with nothing in it is deleted rather than stored. */
export function isFeedbackEmpty(f: FeedbackFields): boolean {
  return f.stars == null && f.comment.trim() === '' && !f.madeIt;
}

/**
 * A cook has activity when it has any star rating, non-empty comment,
 * "I made it" tick or photo.
 */
export function hasActivity(cookFeedback: FeedbackFields[], photoCount: number): boolean {
  return photoCount > 0 || cookFeedback.some((f) => !isFeedbackEmpty(f));
}

/**
 * Whether a cook counts as cooked (design section 5): any day before today,
 * rated or not, since a dinner nobody rated was usually still cooked; today
 * once it has activity.
 */
export function isCounted(cookDate: IsoDate, active: boolean, today: IsoDate): boolean {
  return cookDate < today || active;
}

// ---------------------------------------------------------------------------
// Still to rate (design section 5)

/** A dinner is still to rate for this many days before today, then drops off. */
export const STILL_TO_RATE_DAYS = 7;

/**
 * The days still to rate for one person, newest first: a day before today and
 * no more than STILL_TO_RATE_DAYS back, with at least one dish, on none of
 * which the person has stars. Stars on any one dish take the day off.
 */
export function stillToRateDates(
  cooks: Pick<CookRow, 'id' | 'date'>[],
  hasStars: (cookId: string) => boolean,
  today: IsoDate,
): IsoDate[] {
  const first = addDays(today, -STILL_TO_RATE_DAYS);
  const rated = new Map<IsoDate, boolean>();
  for (const c of cooks) {
    if (c.date >= today || c.date < first) continue;
    rated.set(c.date, (rated.get(c.date) ?? false) || hasStars(c.id));
  }
  return [...rated]
    .filter(([, done]) => !done)
    .map(([date]) => date)
    .sort((a, b) => b.localeCompare(a));
}

// ---------------------------------------------------------------------------
// Dishes that need details (design section 5)

/**
 * A dish needs details when it has no recipe text, nobody has said it needs
 * none, and it is not archived.
 */
export function needsDetails(
  dish: Pick<DishRow, 'recipe' | 'noRecipeNeeded' | 'archivedAt'>,
): boolean {
  return !hasRecipeText(dish.recipe) && !dish.noRecipeNeeded && dish.archivedAt === null;
}

// ---------------------------------------------------------------------------
// Order within a day (design 6.1)

type DayOrderFields = Pick<CookRow, 'position' | 'createdAt' | 'id'>;

/** A day's cooks in order: by position, then the order they were added. */
export function byDayOrder(a: DayOrderFields, b: DayOrderFields): number {
  return (
    a.position - b.position || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
  );
}

/** The position for a cook added to a day: after everything already there. */
export function nextPosition(dayCooks: Pick<CookRow, 'position'>[]): number {
  return dayCooks.reduce((max, c) => Math.max(max, c.position + 1), 0);
}

/**
 * A day's cook ids, in order, after placing `id` in it: out of wherever it
 * was, then at `index` among the others (0 is the top), or last when `index`
 * is omitted or past the end. Each cook's new position is its index here.
 */
export function placeInDay(dayIds: string[], id: string, index?: number): string[] {
  const others = dayIds.filter((d) => d !== id);
  const at = index === undefined ? others.length : Math.min(index, others.length);
  return [...others.slice(0, at), id, ...others.slice(at)];
}

/** Sort people into household order (the order they were added). */
export function householdOrder<T extends Pick<PersonRow, 'createdAt' | 'id'>>(people: T[]): T[] {
  return [...people].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}

/** Derived numbers for one cook. `feedback` is that cook's rows only. */
export function cookStats(
  feedback: FeedbackRow[],
  photoCount: number,
  people: PersonRow[],
): CookStats {
  const stars = feedback.flatMap((f) => (f.stars == null ? [] : [f.stars]));
  const makers = new Set(feedback.filter((f) => f.madeIt).map((f) => f.personId));
  return {
    average: mean1(stars),
    ratingCount: stars.length,
    commentCount: feedback.filter((f) => f.comment.trim() !== '').length,
    photoCount,
    madeBy: householdOrder(people)
      .filter((p) => makers.has(p.id))
      .map((p) => ({ id: p.id, name: p.name })),
    hasActivity: hasActivity(feedback, photoCount),
  };
}

/**
 * Derived numbers for one dish. `cooks` are that dish's cooks; the lookups give
 * each cook's feedback rows and photo count.
 */
export function dishStats(
  cooks: CookRow[],
  feedbackFor: (cookId: string) => FeedbackRow[],
  photoCountFor: (cookId: string) => number,
  today: IsoDate,
): DishStats {
  const counted = cooks.filter((c) =>
    isCounted(c.date, hasActivity(feedbackFor(c.id), photoCountFor(c.id)), today),
  );
  const stars = counted.flatMap((c) =>
    feedbackFor(c.id).flatMap((f) => (f.stars == null ? [] : [f.stars])),
  );
  const lastCooked = counted.reduce<IsoDate | null>(
    (latest, c) => (latest == null || c.date > latest ? c.date : latest),
    null,
  );
  return {
    average: mean1(stars),
    ratingCount: stars.length,
    timesCooked: counted.length,
    lastCooked,
  };
}

/**
 * Each person's average across every rating they gave the dish, in household
 * order. People who never rated it are left out.
 */
export function perPersonAverages(
  dishFeedback: FeedbackRow[],
  people: PersonRow[],
): PersonAverage[] {
  const byPerson = new Map<string, number[]>();
  for (const f of dishFeedback) {
    if (f.stars == null) continue;
    const list = byPerson.get(f.personId) ?? [];
    list.push(f.stars);
    byPerson.set(f.personId, list);
  }
  return householdOrder(people).flatMap((p) => {
    const stars = byPerson.get(p.id);
    if (!stars) return [];
    return [{ person: { id: p.id, name: p.name }, average: mean1(stars)!, count: stars.length }];
  });
}

/**
 * Dish cover: the dish's own photo, else the photo from its most recent cook
 * that has one (newest photo on that cook), else null for the placeholder tile.
 */
export function pickCover(
  dishPhoto: PhotoRow | null,
  cookPhotos: { photo: PhotoRow; cookDate: IsoDate }[],
): PhotoRow | null {
  if (dishPhoto) return dishPhoto;
  let best: { photo: PhotoRow; cookDate: IsoDate } | null = null;
  for (const cp of cookPhotos) {
    if (
      best == null ||
      cp.cookDate > best.cookDate ||
      (cp.cookDate === best.cookDate && cp.photo.createdAt > best.photo.createdAt)
    ) {
      best = cp;
    }
  }
  return best?.photo ?? null;
}

// ---------------------------------------------------------------------------
// Dish names and search

/** Dish names are unique within a household, ignoring case and surrounding spaces. */
export function normalizeDishName(name: string): string {
  return name.trim().toLocaleLowerCase();
}

/**
 * The site a dish link belongs to (design section 5, Site icons): its host,
 * lower-cased, without a leading `www.`. Null for no link, or one that is not
 * an http(s) URL.
 */
export function siteKey(link: string | null | undefined): string | null {
  if (!link?.trim()) return null;
  try {
    const url = new URL(link.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const host = url.hostname
      .toLowerCase()
      .replace(/\.$/, '')
      .replace(/^www\./, '');
    return host === '' ? null : host;
  } catch {
    return null;
  }
}

/** Query parameters that sharing a page adds to its address, which do not say which page it is. */
const SHARING_PARAM =
  /^(?:utm_.*|smid|smtyp|unlocked_article_code|referringsource|fbclid|gclid|igshid|mc_cid|mc_eid)$/i;

/**
 * Which page a link goes to (design 6.6, From the browser bookmark): links
 * with the same key are the same page. Null when it is not a web address.
 */
export function pageKey(link: string | null | undefined): string | null {
  const site = siteKey(link);
  if (!site) return null;
  const url = new URL(link!.trim());
  const params = [...url.searchParams]
    .filter(([name]) => !SHARING_PARAM.test(name))
    .map((pair) => JSON.stringify(pair))
    .sort();
  return [site, url.port, url.pathname.replace(/\/+$/, ''), ...params].join(' ');
}

/**
 * The dish that has this page's link, or null. Of several, one without a
 * recipe comes first, then one that is not archived.
 */
export function dishWithLink<D extends Pick<DishRow, 'linkUrl' | 'recipe' | 'archivedAt'>>(
  dishes: readonly D[],
  link: string,
): D | null {
  const key = pageKey(link);
  if (!key) return null;
  const rank = (d: D) => (hasRecipeText(d.recipe) ? 2 : 0) + (d.archivedAt ? 1 : 0);
  return (
    dishes.filter((d) => pageKey(d.linkUrl) === key).sort((a, b) => rank(a) - rank(b))[0] ?? null
  );
}

/** Name contains the query, ignoring case. An empty query matches everything. */
export function matchesQuery(name: string, q: string): boolean {
  const needle = q.trim().toLocaleLowerCase();
  return needle === '' || name.toLocaleLowerCase().includes(needle);
}

type Rankable = {
  name: string;
  stats: Pick<DishStats, 'average' | 'lastCooked'>;
  /** When the dish was added; needed only for the `added` sort. */
  createdAt?: string;
};

function byName(a: Rankable, b: Rankable): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
}

/** Most recently cooked first; never-cooked last. */
function byRecent(a: Rankable, b: Rankable): number {
  const la = a.stats.lastCooked;
  const lb = b.stats.lastCooked;
  if (la === lb) return 0;
  if (la == null) return 1;
  if (lb == null) return -1;
  return la > lb ? -1 : 1;
}

/** Newest dish first. */
function byAdded(a: Rankable, b: Rankable): number {
  return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
}

/** Highest average first; unrated last. */
function byAverage(a: Rankable, b: Rankable): number {
  const aa = a.stats.average;
  const ab = b.stats.average;
  if (aa === ab) return 0;
  if (aa == null) return 1;
  if (ab == null) return -1;
  return ab - aa;
}

/**
 * Sorting for dish lists. `relevance` (planning search, design 6.1): names
 * starting with the query first, then most recently cooked, then by name.
 */
export function compareDishes(
  sort: 'relevance' | 'name' | 'average' | 'recent' | 'added',
  q = '',
): (a: Rankable, b: Rankable) => number {
  switch (sort) {
    case 'name':
      return byName;
    case 'average':
      return (a, b) => byAverage(a, b) || byName(a, b);
    case 'recent':
      return (a, b) => byRecent(a, b) || byName(a, b);
    case 'added':
      return (a, b) => byAdded(a, b) || byName(a, b);
    case 'relevance': {
      const needle = q.trim().toLocaleLowerCase();
      const starts = (r: Rankable) => (r.name.toLocaleLowerCase().startsWith(needle) ? 0 : 1);
      return (a, b) => starts(a) - starts(b) || byRecent(a, b) || byName(a, b);
    }
  }
}

// ---------------------------------------------------------------------------
// Ideas shelves (design 6.9)

/** At most this many dishes on each shelf. */
export const IDEAS_PER_SHELF = 12;
export const MOST_LOVED_MIN_AVERAGE = 4;
export const MOST_LOVED_MIN_RATINGS = 3;
/** Bring it back: an average over this. */
export const BRING_BACK_OVER_AVERAGE = 3;
/** Bring it back: last cooked more than this many days before today. */
export const BRING_BACK_AFTER_DAYS = 30;
export const HEAVY_ROTATION_MIN_COOKS = 3;
export const HEAVY_ROTATION_MIN_AVERAGE = 3;

/** Has a recipe to cook from: stored recipe text, a link, or a cookbook title. */
export function hasRecipeSource(
  dish: Pick<DishRow, 'recipe' | 'linkUrl' | 'cookbookTitle'>,
): boolean {
  return hasRecipeText(dish.recipe) || !!dish.linkUrl?.trim() || !!dish.cookbookTitle?.trim();
}

export interface IdeaCandidate {
  id: string;
  name: string;
  createdAt: string;
  stats: DishStats;
  hasRecipe: boolean;
  /** Has a cook on today or a later date, with or without activity. */
  planned: boolean;
}

const byNameOf = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
const desc = (a: number | null, b: number | null) => (b ?? 0) - (a ?? 0);

/**
 * The dishes on each Ideas shelf, in the shelf's order, at most
 * IDEAS_PER_SHELF each. A planned dish is on no shelf; a dish may be on several.
 */
export function ideaShelves<T extends IdeaCandidate>(
  dishes: T[],
  today: IsoDate,
): Record<IdeaShelfKey, T[]> {
  const open = dishes.filter((d) => !d.planned);
  const shelf = (keep: (d: T) => boolean, order: (a: T, b: T) => number) =>
    open.filter(keep).sort(order).slice(0, IDEAS_PER_SHELF);
  const bringBackBefore = addDays(today, -BRING_BACK_AFTER_DAYS);

  return {
    'most-loved': shelf(
      ({ stats: s }) =>
        s.average != null &&
        s.average >= MOST_LOVED_MIN_AVERAGE &&
        s.ratingCount >= MOST_LOVED_MIN_RATINGS,
      (a, b) =>
        desc(a.stats.average, b.stats.average) ||
        b.stats.ratingCount - a.stats.ratingCount ||
        byNameOf(a, b),
    ),
    'try-something-new': shelf(
      (d) => d.stats.timesCooked === 0 && d.hasRecipe,
      (a, b) => b.createdAt.localeCompare(a.createdAt) || byNameOf(a, b),
    ),
    'bring-it-back': shelf(
      ({ stats: s }) =>
        s.average != null &&
        s.average > BRING_BACK_OVER_AVERAGE &&
        s.lastCooked != null &&
        s.lastCooked < bringBackBefore,
      (a, b) =>
        a.stats.lastCooked!.localeCompare(b.stats.lastCooked!) ||
        desc(a.stats.average, b.stats.average) ||
        byNameOf(a, b),
    ),
    'heavy-rotation': shelf(
      ({ stats: s }) =>
        s.timesCooked >= HEAVY_ROTATION_MIN_COOKS &&
        s.average != null &&
        s.average >= HEAVY_ROTATION_MIN_AVERAGE,
      (a, b) =>
        b.stats.timesCooked - a.stats.timesCooked ||
        desc(a.stats.average, b.stats.average) ||
        byNameOf(a, b),
    ),
  };
}

// ---------------------------------------------------------------------------
// Day notes (design 6.1)

/**
 * Which of the three kinds a day note is, from its words: leftovers, dining
 * out, or any other note. Nothing is stored about it. The Plan picks the
 * note's icon by it, and the usage log records it in place of the words.
 */
export function noteKind(text: string): NoteKind {
  const t = text.trim().toLowerCase();
  if (/\bleft-?overs?\b/.test(t)) return 'leftovers';
  if (
    /^out\b/.test(t) ||
    /\b(eat(ing)? out|din(e|ing) out|out to (eat|dinner|lunch)|dinner out|lunch out|night out|take-?out|take-?away|take out|restaurant)\b/.test(
      t,
    )
  ) {
    return 'out';
  }
  return 'other';
}

// ---------------------------------------------------------------------------
// Guards (design section 7)

export type RuleCheck = { ok: true } | { ok: false; code: ErrorCode; message: string };

const ok: RuleCheck = { ok: true };

export function checkAddCook(args: { dishAlreadyOnDay: boolean }): RuleCheck {
  if (args.dishAlreadyOnDay) {
    return { ok: false, code: 'conflict', message: 'That dish is already on this day.' };
  }
  return ok;
}

export function checkMoveCook(args: {
  targetDate: IsoDate;
  today: IsoDate;
  hasActivity: boolean;
  dishAlreadyOnTarget: boolean;
}): RuleCheck {
  if (args.dishAlreadyOnTarget) {
    return { ok: false, code: 'conflict', message: 'That dish is already on that day.' };
  }
  if (args.hasActivity && args.targetDate > args.today) {
    return {
      ok: false,
      code: 'rule',
      message: 'A dish that already has feedback cannot move to a future day.',
    };
  }
  return ok;
}

/** A day holds one note, so a note cannot move onto a day that has one (design 7). */
export function checkMoveNote(args: { targetHasNote: boolean }): RuleCheck {
  if (args.targetHasNote) {
    return { ok: false, code: 'conflict', message: 'That day already has a note.' };
  }
  return ok;
}

/** Feedback and cook photos can only be added on or after the cook's day. */
export function checkFeedbackAllowed(cookDate: IsoDate, today: IsoDate): RuleCheck {
  if (cookDate > today) {
    return { ok: false, code: 'rule', message: 'You can rate a dish from its day onward.' };
  }
  return ok;
}

/** A dish name another dish already has (design section 7), archived or not. */
export function duplicateDishNameMessage(name: string, archived: boolean): string {
  const shown = name.trim();
  return archived
    ? `There's an archived dish called “${shown}”. Restore it from Archived dishes.`
    : `There is already a dish called “${shown}”.`;
}

/**
 * A dish's link is a web address (design section 7): everyone in the household
 * opens it, so only http and https are kept. No link at all is fine.
 */
export function checkDishLink(link: string | null | undefined): RuleCheck {
  if (!link?.trim()) return ok;
  try {
    const { protocol } = new URL(link.trim());
    if (protocol === 'http:' || protocol === 'https:') return ok;
  } catch {
    // Not an address at all: refused below.
  }
  return { ok: false, code: 'invalid', message: 'A link has to start with http:// or https://.' };
}

/** Archiving a dish takes it off every day after today (design section 5, Archived dishes). */
export function isTakenOffByArchive(cookDate: IsoDate, today: IsoDate): boolean {
  return cookDate > today;
}

export function checkDeleteDish(timesCooked: number): RuleCheck {
  if (timesCooked > 0) {
    return {
      ok: false,
      code: 'rule',
      message: 'A dish that has been cooked cannot be deleted. You can rename it instead.',
    };
  }
  return ok;
}

export function checkRemovePerson(feedbackCount: number): RuleCheck {
  if (feedbackCount > 0) {
    return {
      ok: false,
      code: 'rule',
      message: 'Someone who has left feedback cannot be removed. You can rename them instead.',
    };
  }
  return ok;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * The confirmation text for removing a cook, or null when it has no activity
 * and should be removed without asking. "This deletes 3 ratings and 1 photo."
 */
export function removeCookWarning(stats: CookStats): string | null {
  if (!stats.hasActivity) return null;
  const parts = [
    stats.ratingCount > 0 ? plural(stats.ratingCount, 'rating', 'ratings') : null,
    stats.commentCount > 0 ? plural(stats.commentCount, 'comment', 'comments') : null,
    stats.photoCount > 0 ? plural(stats.photoCount, 'photo', 'photos') : null,
  ].filter((p): p is string => p != null);
  if (parts.length === 0) return 'This deletes who made it.';
  const list =
    parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
  return `This deletes ${list}.`;
}
