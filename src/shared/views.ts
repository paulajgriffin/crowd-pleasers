/**
 * Builds every view in the contract from stored rows, using the rules.
 *
 * The fake Api calls these on its in-memory rows; the server calls them on rows
 * loaded from SQLite. Pass the rows a view needs (the server may pass a subset,
 * e.g. only the dates in a plan range plus those dishes' cooks).
 */
import { addDays, dateRange, todayIn } from './dates';
import { dishDetails } from './details';
import { GROCERY_DAYS } from './groceries';
import { findDish, foundRank, type Found } from './search';
import { suggestDishes } from './suggestions';
import { DIET_ANSWERS_FOR, type DietKey } from './diets';
import {
  byTagOrder,
  dishLabels,
  hasOrAnswersFor,
  isAutoTag,
  isFiltering,
  passesFilter,
} from './tags';
import { IdeaShelfKey, TAG_GROUPS } from './types';
import {
  byDayOrder,
  compareDishes,
  cookStats,
  dishStats,
  householdOrder,
  isCounted,
  perPersonAverages,
  pickCover,
  checkDeleteDish,
  hasRecipeSource,
  ideaShelves,
  dishWithLink,
  needsDetails,
  siteKey,
  stillToRateDates,
} from './rules';
import type {
  Bootstrap,
  CookCard,
  CookRow,
  CookSummary,
  DayNoteRow,
  DaySheet,
  Dish,
  DishDetail,
  DishListItem,
  DishQuery,
  DishRef,
  DishRow,
  DishStats,
  DishTag,
  DishTagRow,
  FeedbackRow,
  GroceriesView,
  HouseholdRow,
  IdeasView,
  IsoDate,
  LinkedDish,
  Person,
  PersonRow,
  Photo,
  PhotoRow,
  PlanView,
  SiteRow,
  StillToRateView,
  SuggestionsView,
  TagList,
  TagRow,
} from './types';

export interface Rows {
  household: HouseholdRow;
  people: PersonRow[];
  dishes: DishRow[];
  /** The household's list of tags, and which dish has which (design section 5, Tags). */
  tags: TagRow[];
  dishTags: DishTagRow[];
  cooks: CookRow[];
  feedback: FeedbackRow[];
  photos: PhotoRow[];
  dayNotes: DayNoteRow[];
  sites: SiteRow[];
}

/** Turns a stored photo into the URLs the client loads. */
export type PhotoUrls = (photo: PhotoRow) => Photo;

/** Default URLs on the real server: `/photos/<id>.jpg` and `/photos/<id>-thumb.jpg`. */
export const serverPhotoUrls: PhotoUrls = (p) => ({
  id: p.id,
  url: `/photos/${p.id}.jpg`,
  thumbUrl: `/photos/${p.id}-thumb.jpg`,
});

/** Turns a site with an icon into the icon's URL. */
export type SiteIconUrl = (site: SiteRow & { iconId: string }) => string;

/** Default URL on the real server: `/photos/<icon id>.png` (design section 9, Site icons). */
export const serverSiteIconUrl: SiteIconUrl = (s) => `/photos/${s.iconId}.png`;

function groupBy<T>(items: T[], key: (t: T) => string | null): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    if (k == null) continue;
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

const byCreated = (a: { createdAt: string; id: string }, b: { createdAt: string; id: string }) =>
  a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

export function createViews(
  rows: Rows,
  photoUrls: PhotoUrls,
  siteIconUrl: SiteIconUrl = serverSiteIconUrl,
) {
  const people = householdOrder(rows.people);
  const peopleById = new Map(people.map((p) => [p.id, p]));
  const dishesById = new Map(rows.dishes.map((d) => [d.id, d]));
  const cooksById = new Map(rows.cooks.map((c) => [c.id, c]));
  const cooksByDish = groupBy(rows.cooks, (c) => c.dishId);
  const cooksByDate = groupBy(rows.cooks, (c) => c.date);
  const feedbackByCook = groupBy(rows.feedback, (f) => f.cookId);
  const photosByCook = groupBy([...rows.photos].sort(byCreated), (p) => p.cookId);
  const noteByDate = new Map(rows.dayNotes.map((n) => [n.date, n.text]));
  const dishPhotoByDish = new Map(
    rows.photos.filter((p) => p.dishId != null).map((p) => [p.dishId!, p]),
  );

  const tagsById = new Map(rows.tags.map((t) => [t.id, t]));
  const tagIdsByDish = groupBy(rows.dishTags, (dt) => dt.dishId);
  /** A dish's tags, in the groups' order and then the list's. */
  function tagsOf(dishId: string): DishTag[] {
    return (tagIdsByDish.get(dishId) ?? [])
      .flatMap((dt) => tagsById.get(dt.tagId) ?? [])
      .sort(byTagOrder)
      .map((t) => ({ id: t.id, group: t.group, name: t.name }));
  }
  const tagOf = (id: string) => tagsById.get(id);
  /** The household's diet tags that a stricter one answers for, by the stricter one's key. */
  const looserDiets = new Map(
    Object.entries(DIET_ANSWERS_FOR).map(([key, looser]) => [
      key,
      rows.tags.filter(
        (t) => t.group === 'free' && t.key !== null && looser.includes(t.key as DietKey),
      ),
    ]),
  );
  /** The names of the looser diets a dish's own diets answer for. */
  function alsoFoundBy(dishId: string): string[] {
    return (tagIdsByDish.get(dishId) ?? []).flatMap((dt) => {
      const tag = tagsById.get(dt.tagId);
      return tag?.group === 'free' && tag.key
        ? (looserDiets.get(tag.key) ?? []).map((t) => t.name)
        : [];
    });
  }

  const siteIconByHost = new Map(
    rows.sites.flatMap((s) =>
      s.iconId ? [[s.host, siteIconUrl({ ...s, iconId: s.iconId })]] : [],
    ),
  );
  /** The icon of the site the dish links to, or null (design section 5, Site icons). */
  const siteIconOf = (dish: DishRow) => siteIconByHost.get(siteKey(dish.linkUrl) ?? '') ?? null;

  const feedbackFor = (cookId: string) => feedbackByCook.get(cookId) ?? [];
  const photosFor = (cookId: string) => photosByCook.get(cookId) ?? [];
  const photoCountFor = (cookId: string) => photosFor(cookId).length;

  /** Feedback in household order (people first added come first). */
  const orderedFeedback = (cookId: string) =>
    feedbackFor(cookId)
      .filter((f) => peopleById.has(f.personId))
      .sort(
        (a, b) =>
          people.indexOf(peopleById.get(a.personId)!) - people.indexOf(peopleById.get(b.personId)!),
      );

  function cover(dishId: string): Photo | null {
    const cookPhotos = (cooksByDish.get(dishId) ?? []).flatMap((c) =>
      photosFor(c.id).map((photo) => ({ photo, cookDate: c.date })),
    );
    const picked = pickCover(dishPhotoByDish.get(dishId) ?? null, cookPhotos);
    return picked ? photoUrls(picked) : null;
  }

  function dishRef(dish: DishRow): DishRef {
    return {
      id: dish.id,
      name: dish.name,
      cover: cover(dish.id),
      siteIcon: siteIconOf(dish),
      needsDetails: needsDetails(dish),
    };
  }

  function statsOfDish(dishId: string, today: IsoDate): DishStats {
    return dishStats(cooksByDish.get(dishId) ?? [], feedbackFor, photoCountFor, today);
  }

  function person(p: PersonRow): Person {
    return { id: p.id, name: p.name, notes: p.notes };
  }

  function cookCard(cook: CookRow): CookCard {
    const dish = dishesById.get(cook.dishId)!;
    return {
      id: cook.id,
      date: cook.date,
      dish: dishRef(dish),
      stats: cookStats(feedbackFor(cook.id), photoCountFor(cook.id), people),
    };
  }

  function cookSummary(cook: CookRow): CookSummary {
    return {
      ...cookCard(cook),
      photos: photosFor(cook.id).map(photoUrls),
      feedback: orderedFeedback(cook.id).map((f) => {
        const p = peopleById.get(f.personId)!;
        return {
          person: { id: p.id, name: p.name },
          stars: f.stars,
          comment: f.comment,
          madeIt: f.madeIt,
        };
      }),
    };
  }

  function cooksOn(date: IsoDate): CookRow[] {
    return [...(cooksByDate.get(date) ?? [])].sort(byDayOrder);
  }

  function dish(row: DishRow): Dish {
    const photo = dishPhotoByDish.get(row.id);
    return {
      id: row.id,
      name: row.name,
      linkUrl: row.linkUrl,
      cookbookTitle: row.cookbookTitle,
      cookbookPage: row.cookbookPage,
      recipe: row.recipe,
      details: dishDetails(row),
      tags: tagsOf(row.id),
      notes: row.notes,
      photo: photo ? photoUrls(photo) : null,
      siteIcon: siteIconOf(row),
      noRecipeNeeded: row.noRecipeNeeded,
      needsDetails: needsDetails(row),
    };
  }

  return {
    cookStatsOf: (cookId: string) => cookStats(feedbackFor(cookId), photoCountFor(cookId), people),
    dishStatsOf: statsOfDish,

    bootstrap(today: IsoDate): Bootstrap {
      return { household: rows.household, today, people: people.map(person) };
    },

    people(): Person[] {
      return people.map(person);
    },

    plan(from: IsoDate, to: IsoDate, today: IsoDate): PlanView {
      return {
        today,
        days: dateRange(from, to).map((date) => ({
          date,
          cooks: cooksOn(date).map(cookCard),
          note: noteByDate.get(date) ?? null,
        })),
      };
    },

    /** The next 14 days with their dishes' ingredient lines (design 6.11). */
    groceries(today: IsoDate): GroceriesView {
      return {
        today,
        days: dateRange(today, addDays(today, GROCERY_DAYS - 1)).map((date) => ({
          date,
          note: noteByDate.get(date) ?? null,
          dishes: cooksOn(date).map((cook) => {
            const d = dishesById.get(cook.dishId)!;
            return {
              cookId: cook.id,
              dish: dishRef(d),
              recipeYield: d.recipe?.recipeYield ?? null,
              ingredients: d.recipe?.recipeIngredient ?? [],
              cookbookTitle: d.cookbookTitle,
              cookbookPage: d.cookbookPage,
              linkUrl: d.linkUrl,
            };
          }),
        })),
      };
    },

    /**
     * The dinners of the last seven days that this person has given no stars
     * to, newest first (design section 5, Still to rate). A person who is not
     * in the household has none.
     */
    stillToRate(personId: string, today: IsoDate): StillToRateView {
      if (!peopleById.has(personId)) return { today, days: [] };
      const hasStars = (cookId: string) =>
        feedbackFor(cookId).some((f) => f.personId === personId && f.stars != null);
      return {
        today,
        days: stillToRateDates(rows.cooks, hasStars, today).map((date) => ({
          date,
          dishes: cooksOn(date).map((cook) => dishRef(dishesById.get(cook.dishId)!)),
        })),
      };
    },

    cookCard(cookId: string): CookCard | null {
      const cook = cooksById.get(cookId);
      return cook ? cookCard(cook) : null;
    },

    cookSummary(cookId: string): CookSummary | null {
      const cook = cooksById.get(cookId);
      return cook ? cookSummary(cook) : null;
    },

    daySheet(date: IsoDate, today: IsoDate): DaySheet {
      return {
        date,
        today,
        people: people.map(person),
        cooks: cooksOn(date).map((cook) => ({
          id: cook.id,
          dish: dishRef(dishesById.get(cook.dishId)!),
          feedback: orderedFeedback(cook.id).map((f) => ({
            personId: f.personId,
            stars: f.stars,
            comment: f.comment,
            madeIt: f.madeIt,
          })),
          photos: photosFor(cook.id).map(photoUrls),
        })),
      };
    },

    dishList(query: DishQuery, today: IsoDate): DishListItem[] {
      const q = query.q ?? '';
      const sort = query.sort ?? (q.trim() ? 'relevance' : 'name');
      const archived = query.archived ?? 'hide';
      const compare = compareDishes(sort, q);
      // `last`: archived dishes after all the others, each group in the sort's order.
      const archivedLast = (a: { archived: boolean }, b: { archived: boolean }) =>
        Number(a.archived) - Number(b.archived);
      // By relevance, a dish found by its name comes before one found by a tag or detail,
      // and that before one found by an ingredient (design section 5, Search by ingredient).
      const byNameFirst = (a: { by: Found['by'] }, b: { by: Found['by'] }) =>
        sort === 'relevance' ? foundRank(a.by) - foundRank(b.by) : 0;
      // Tags, details and ingredients are read only when the search or the filter needs
      // them (design section 5, Tags, Finding dishes).
      const searching = q.trim() !== '';
      const filtering = isFiltering(query);
      return (
        rows.dishes
          .filter((d) =>
            archived === 'hide'
              ? d.archivedAt === null
              : archived === 'only'
                ? d.archivedAt !== null
                : true,
          )
          // The Needs details view (design 6.4): only the dishes that need them.
          .filter((d) => query.needs !== 'details' || needsDetails(d))
          .flatMap((d) => {
            let found: Found = { by: 'name', foundIn: [] };
            if (searching || filtering) {
              const details = dishDetails(d);
              const tags = tagsOf(d.id);
              if (
                filtering &&
                !passesFilter({ tagIds: new Set(tags.map((t) => t.id)), ...details }, query, tagOf)
              ) {
                return [];
              }
              const by = findDish(
                {
                  name: d.name,
                  labels: dishLabels({ tags, ...details, alsoFoundBy: alsoFoundBy(d.id) }),
                  ingredients: d.recipe?.recipeIngredient ?? [],
                },
                q,
              );
              if (by === null) return [];
              found = by;
            }
            return [
              {
                id: d.id,
                name: d.name,
                cover: cover(d.id),
                siteIcon: siteIconOf(d),
                stats: statsOfDish(d.id, today),
                archived: d.archivedAt !== null,
                needsDetails: needsDetails(d),
                foundIn: found.foundIn,
                createdAt: d.createdAt,
                by: found.by,
              },
            ];
          })
          .sort((a, b) => archivedLast(a, b) || byNameFirst(a, b) || compare(a, b))
          .map(({ createdAt: _added, by: _by, ...item }) => item)
      );
    },

    /**
     * The household's list of tags (design section 5, Tags): every group in
     * order, each tag with how many unarchived dishes have it.
     */
    tagList(): TagList {
      const live = new Set(rows.dishes.filter((d) => d.archivedAt === null).map((d) => d.id));
      const counts = new Map<string, number>();
      for (const dt of rows.dishTags) {
        if (live.has(dt.dishId)) counts.set(dt.tagId, (counts.get(dt.tagId) ?? 0) + 1);
      }
      // What the filter finds: for a diet, the dishes with a stricter one too.
      const liveTagSets = [...live].map(
        (id) => new Set((tagIdsByDish.get(id) ?? []).map((dt) => dt.tagId)),
      );
      const found = (t: { id: string; group: (typeof TAG_GROUPS)[number] }) =>
        t.group === 'free'
          ? liveTagSets.filter((ids) => hasOrAnswersFor(ids, t.id, tagOf)).length
          : (counts.get(t.id) ?? 0);
      const ordered = [...rows.tags].sort(byTagOrder);
      return TAG_GROUPS.map((group) => ({
        group,
        tags: ordered
          .filter((t) => t.group === group)
          .map((t) => ({
            id: t.id,
            group,
            name: t.name,
            key: t.key,
            auto: isAutoTag(t.key),
            dishCount: counts.get(t.id) ?? 0,
            foundCount: found(t),
          })),
      }));
    },

    /** The Ideas shelves (design 6.9), every shelf in order, empty ones included. */
    ideas(today: IsoDate): IdeasView {
      // An archived dish is never on a shelf (design 6.9).
      const candidates = rows.dishes
        .filter((d) => d.archivedAt === null)
        .map((d) => ({
          id: d.id,
          name: d.name,
          createdAt: d.createdAt,
          stats: statsOfDish(d.id, today),
          hasRecipe: hasRecipeSource(d),
          planned: (cooksByDish.get(d.id) ?? []).some((c) => c.date >= today),
        }));
      const shelves = ideaShelves(candidates, today);
      const item = (d: (typeof candidates)[number]): DishListItem => ({
        id: d.id,
        name: d.name,
        cover: cover(d.id),
        siteIcon: siteIconOf(dishesById.get(d.id)!),
        stats: d.stats,
        archived: false,
        needsDetails: needsDetails(dishesById.get(d.id)!),
        foundIn: [],
      });
      return {
        today,
        shelves: IdeaShelfKey.options.map((key) => ({ key, dishes: shelves[key].map(item) })),
      };
    },

    /**
     * The suggested dishes (design section 5, Suggestions), most likely first,
     * each as the Dishes list gives it with its reason. Never the score.
     */
    suggestions(today: IsoDate): SuggestionsView {
      const { timezone } = rows.household;
      const candidates = rows.dishes.map((d) => {
        const stats = statsOfDish(d.id, today);
        return {
          id: d.id,
          name: d.name,
          createdAt: d.createdAt,
          // The day it was added is the household's, like "today".
          addedOn: Number.isNaN(Date.parse(d.createdAt))
            ? today
            : todayIn(timezone, new Date(d.createdAt)),
          archived: d.archivedAt !== null,
          ingredients: d.recipe?.recipeIngredient ?? [],
          stats,
          average: stats.average,
        };
      });
      return {
        today,
        dishes: suggestDishes(candidates, rows.cooks, today).map(({ dish: d, reason }) => ({
          id: d.id,
          name: d.name,
          cover: cover(d.id),
          siteIcon: siteIconOf(dishesById.get(d.id)!),
          stats: d.stats,
          archived: false,
          needsDetails: needsDetails(dishesById.get(d.id)!),
          foundIn: [],
          reason,
        })),
      };
    },

    dish(dishId: string): Dish | null {
      const row = dishesById.get(dishId);
      return row ? dish(row) : null;
    },

    linkedDish(link: string): LinkedDish {
      return { dishId: dishWithLink(rows.dishes, link)?.id ?? null };
    },

    dishDetail(dishId: string, today: IsoDate): DishDetail | null {
      const row = dishesById.get(dishId);
      if (!row) return null;
      const cooks = cooksByDish.get(dishId) ?? [];
      const stats = statsOfDish(dishId, today);
      const counted = cooks
        .map(cookSummary)
        .filter((c) => isCounted(c.date, c.stats.hasActivity, today))
        .sort((a, b) => b.date.localeCompare(a.date));
      const dishFeedback = cooks.flatMap((c) => feedbackFor(c.id));
      return {
        ...dish(row),
        cover: cover(dishId),
        stats,
        perPerson: perPersonAverages(dishFeedback, people),
        history: counted,
        canDelete: checkDeleteDish(stats.timesCooked).ok,
        archived: row.archivedAt !== null,
      };
    },
  };
}

export type Views = ReturnType<typeof createViews>;
