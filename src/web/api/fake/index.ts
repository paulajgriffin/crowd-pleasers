/**
 * The fake Api: the whole app on in-memory rows, enforcing the same rules
 * (design section 7) the server will, through the shared rule functions.
 */
import { buildDash } from '../../../shared/dash';
import type { z } from 'zod';
import { calendarFeedPath } from '../../../shared/calendar';
import { isIsoDate } from '../../../shared/dates';
import { fixtureLinkPreviews } from '../../../shared/fixtures';
import { recipeFromJsonLd } from '../../../shared/recipe';
import {
  assignTags,
  duplicateTagNameMessage,
  nextTagPosition,
  normalizeTagName,
  starterKeyFor,
} from '../../../shared/tags';
import {
  byDayOrder,
  checkAddCook,
  checkDeleteDish,
  checkDishLink,
  duplicateDishNameMessage,
  isTakenOffByArchive,
  checkFeedbackAllowed,
  checkMoveCook,
  checkMoveNote,
  checkRemovePerson,
  isFeedbackEmpty,
  nextPosition,
  normalizeDishName,
  placeInDay,
} from '../../../shared/rules';
import {
  CookCreate,
  CookMove,
  DayNoteMove,
  DayNoteSet,
  DishCreate,
  DishUpdate,
  FeedbackPatch,
  PersonCreate,
  PersonUpdate,
  TagCreate,
  TagUpdate,
  type DishRow,
  type FeedbackRow,
  type PhotoRow,
} from '../../../shared/types';
import { ApiError } from '../errors';
import type { Api } from '../types';
import { createFakeStore, enforce, notFound, respond, type FakeStore } from './store';

function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiError('invalid', result.error.issues[0]?.message ?? 'Invalid input.');
  }
  return result.data;
}

function checkDate(date: string): void {
  if (!isIsoDate(date)) throw new ApiError('invalid', 'Expected a date like 2026-11-10.');
}

export function createFakeApi(store: FakeStore = createFakeStore()): Api {
  const { rows } = store;
  // The calendar link (design section 5): made like the server's; the fake serves no feed.
  let calendarToken: string | null = null;

  const findDish = (id: string) => rows.dishes.find((d) => d.id === id) ?? notFound('dish');
  const findCook = (id: string) =>
    rows.cooks.find((c) => c.id === id) ?? notFound('dish on that day');
  const findPerson = (id: string) => rows.people.find((p) => p.id === id) ?? notFound('person');
  const cooksOnDay = (date: string) => rows.cooks.filter((c) => c.date === date).sort(byDayOrder);

  function assertUniqueName(name: string, exceptId?: string) {
    const key = normalizeDishName(name);
    const clash = rows.dishes.find((d) => d.id !== exceptId && normalizeDishName(d.name) === key);
    if (clash) {
      throw new ApiError('conflict', duplicateDishNameMessage(name, clash.archivedAt !== null));
    }
  }

  function dishPhoto(dishId: string): PhotoRow | undefined {
    return rows.photos.find((p) => p.dishId === dishId);
  }

  function removePhotoRow(photoId: string) {
    const i = rows.photos.findIndex((p) => p.id === photoId);
    if (i === -1) return;
    rows.photos.splice(i, 1);
    const url = store.blobUrls.get(photoId);
    if (url) {
      URL.revokeObjectURL(url);
      store.blobUrls.delete(photoId);
    }
  }

  function addPhoto(
    owner: { cookId: string } | { dishId: string },
    source: Blob | string,
  ): PhotoRow {
    const photo: PhotoRow = {
      id: store.newId('ph'),
      householdId: rows.household.id,
      cookId: 'cookId' in owner ? owner.cookId : null,
      dishId: 'dishId' in owner ? owner.dishId : null,
      sourceUrl: typeof source === 'string' ? source : null,
      createdAt: store.now(),
    };
    if (typeof source !== 'string') store.blobUrls.set(photo.id, URL.createObjectURL(source));
    rows.photos.push(photo);
    return photo;
  }

  function setDishPhotoFrom(dishId: string, source: Blob | string): PhotoRow {
    const existing = dishPhoto(dishId);
    if (existing) removePhotoRow(existing.id);
    return addPhoto({ dishId }, source);
  }

  function removeCookRows(cookId: string) {
    rows.feedback = rows.feedback.filter((f) => f.cookId !== cookId);
    for (const p of rows.photos.filter((p) => p.cookId === cookId)) removePhotoRow(p.id);
    rows.cooks = rows.cooks.filter((c) => c.id !== cookId);
  }

  /** Replace a dish's tags; ids not on the household's list are ignored. */
  function setDishTags(dishId: string, tagIds: readonly string[]) {
    const known = new Set(rows.tags.map((t) => t.id));
    rows.dishTags = [
      ...rows.dishTags.filter((dt) => dt.dishId !== dishId),
      ...[...new Set(tagIds)].filter((id) => known.has(id)).map((tagId) => ({ dishId, tagId })),
    ];
  }

  const findTag = (id: string) => rows.tags.find((t) => t.id === id) ?? notFound('tag');
  const tagView = (id: string) =>
    store
      .views()
      .tagList()
      .flatMap((g) => g.tags)
      .find((t) => t.id === id)!;
  function assertUniqueTagName(name: string, exceptId?: string) {
    const key = normalizeTagName(name);
    if (rows.tags.some((t) => t.id !== exceptId && normalizeTagName(t.name) === key)) {
      throw new ApiError('conflict', duplicateTagNameMessage(name));
    }
  }

  function applyDishFields(dish: DishRow, input: z.output<typeof DishUpdate>) {
    if (input.name !== undefined) dish.name = input.name.trim();
    if (input.linkUrl !== undefined) dish.linkUrl = input.linkUrl;
    if (input.cookbookTitle !== undefined) dish.cookbookTitle = input.cookbookTitle;
    if (input.cookbookPage !== undefined) dish.cookbookPage = input.cookbookPage;
    if (input.recipe !== undefined) dish.recipe = input.recipe;
    if (input.notes !== undefined) dish.notes = input.notes;
    if (input.noRecipeNeeded !== undefined) dish.noRecipeNeeded = input.noRecipeNeeded;
    dish.updatedAt = store.now();
  }

  const api: Api = {
    async bootstrap() {
      return respond(store.views().bootstrap(store.today()));
    },

    people: {
      async list() {
        return respond(store.views().people());
      },
      async create(input) {
        const data = parse(PersonCreate, input);
        const person = {
          id: store.newId('p'),
          householdId: rows.household.id,
          name: data.name,
          notes: data.notes ?? '',
          createdAt: store.now(),
        };
        rows.people.push(person);
        return respond({ id: person.id, name: person.name, notes: person.notes });
      },
      async update(id, input) {
        const data = parse(PersonUpdate, input);
        const person = findPerson(id);
        if (data.name !== undefined) person.name = data.name;
        if (data.notes !== undefined) person.notes = data.notes;
        return respond({ id: person.id, name: person.name, notes: person.notes });
      },
      async remove(id) {
        findPerson(id);
        enforce(checkRemovePerson(rows.feedback.filter((f) => f.personId === id).length));
        rows.people = rows.people.filter((p) => p.id !== id);
        return respond(undefined);
      },
    },

    dishes: {
      async list(query = {}) {
        return respond(store.views().dishList(query, store.today()));
      },
      async linked(link) {
        return respond(store.views().linkedDish(link));
      },
      async get(id) {
        return respond(store.views().dishDetail(id, store.today()) ?? notFound('dish'));
      },
      async create(input) {
        const data = parse(DishCreate, input);
        enforce(checkDishLink(data.linkUrl));
        assertUniqueName(data.name);
        const now = store.now();
        const dish: DishRow = {
          id: store.newId('d'),
          householdId: rows.household.id,
          name: data.name,
          linkUrl: null,
          cookbookTitle: null,
          cookbookPage: null,
          recipe: null,
          notes: null,
          createdAt: now,
          updatedAt: now,
          archivedAt: null,
          tagsAssignedAt: now,
          noRecipeNeeded: data.noRecipeNeeded ?? false,
        };
        applyDishFields(dish, data);
        rows.dishes.push(dish);
        // Its tags, once (design section 5, Tags): the form's, or the app's rules'.
        setDishTags(dish.id, data.tagIds ?? assignTags(dish, rows.tags));
        if (data.photoFromUrl) setDishPhotoFrom(dish.id, data.photoFromUrl);
        return respond(store.views().dish(dish.id)!);
      },
      async update(id, input) {
        const data = parse(DishUpdate, input);
        const dish = findDish(id);
        enforce(checkDishLink(data.linkUrl));
        if (data.name !== undefined) assertUniqueName(data.name, id);
        applyDishFields(dish, data);
        if (data.tagIds !== undefined) setDishTags(id, data.tagIds);
        if (data.photoFromUrl) setDishPhotoFrom(id, data.photoFromUrl);
        return respond(store.views().dish(id)!);
      },
      async remove(id) {
        findDish(id);
        enforce(checkDeleteDish(store.views().dishStatsOf(id, store.today()).timesCooked));
        for (const c of rows.cooks.filter((c) => c.dishId === id)) removeCookRows(c.id);
        const photo = dishPhoto(id);
        if (photo) removePhotoRow(photo.id);
        rows.dishes = rows.dishes.filter((d) => d.id !== id);
        rows.dishTags = rows.dishTags.filter((dt) => dt.dishId !== id);
        return respond(undefined);
      },
      async archive(id) {
        const dish = findDish(id);
        const today = store.today();
        for (const c of rows.cooks.filter(
          (c) => c.dishId === id && isTakenOffByArchive(c.date, today),
        )) {
          removeCookRows(c.id);
        }
        dish.archivedAt ??= store.now();
        return respond(store.views().dishDetail(id, store.today())!);
      },
      async restore(id) {
        const dish = findDish(id);
        dish.archivedAt = null;
        return respond(store.views().dishDetail(id, store.today())!);
      },
      async setPhoto(id, file) {
        findDish(id);
        const photo = setDishPhotoFrom(id, file);
        return respond(store.views().dish(id)!.photo ?? notFound(`photo ${photo.id}`));
      },
      async removePhoto(id) {
        findDish(id);
        const photo = dishPhoto(id);
        if (photo) removePhotoRow(photo.id);
        return respond(undefined);
      },
    },

    tags: {
      async list() {
        return respond(store.views().tagList());
      },
      async create(input) {
        const data = parse(TagCreate, input);
        assertUniqueTagName(data.name);
        const tag = {
          id: store.newId('tag'),
          householdId: rows.household.id,
          group: data.group,
          name: data.name,
          key: starterKeyFor(data.group, data.name),
          position: nextTagPosition(rows.tags, data.group),
          createdAt: store.now(),
        };
        rows.tags.push(tag);
        return respond(tagView(tag.id));
      },
      async rename(id, input) {
        const data = parse(TagUpdate, input);
        const tag = findTag(id);
        assertUniqueTagName(data.name, id);
        tag.name = data.name;
        return respond(tagView(id));
      },
      async remove(id) {
        findTag(id);
        rows.tags = rows.tags.filter((t) => t.id !== id);
        rows.dishTags = rows.dishTags.filter((dt) => dt.tagId !== id);
        return respond(undefined);
      },
    },

    async linkPreview(url) {
      const known = fixtureLinkPreviews[url.trim()];
      return respond(
        known
          ? {
              title: known.title,
              imageUrl: known.imageUrl,
              recipe: known.recipe && recipeFromJsonLd(known.recipe),
            }
          : { title: null, imageUrl: null, recipe: null },
      );
    },

    plan: {
      async get(from, to) {
        checkDate(from);
        checkDate(to);
        return respond(store.views().plan(from, to, store.today()));
      },
    },

    cooks: {
      async create(input) {
        const data = parse(CookCreate, input);
        const dish = findDish(data.dishId);
        enforce(
          checkAddCook({
            dishAlreadyOnDay: rows.cooks.some(
              (c) => c.dishId === data.dishId && c.date === data.date,
            ),
          }),
        );
        const cook = {
          id: store.newId('c'),
          householdId: rows.household.id,
          dishId: data.dishId,
          date: data.date,
          position: nextPosition(cooksOnDay(data.date)),
          createdAt: store.now(),
        };
        rows.cooks.push(cook);
        // Putting an archived dish on a day restores it (design section 5).
        dish.archivedAt = null;
        return respond(store.views().cookCard(cook.id)!);
      },
      async get(id) {
        return respond(store.views().cookSummary(id) ?? notFound('dish on that day'));
      },
      async move(id, input) {
        const data = parse(CookMove, input);
        const cook = findCook(id);
        const sameDay = data.date === cook.date;
        if (!sameDay) {
          enforce(
            checkMoveCook({
              targetDate: data.date,
              today: store.today(),
              hasActivity: store.views().cookStatsOf(id).hasActivity,
              dishAlreadyOnTarget: rows.cooks.some(
                (c) => c.id !== id && c.dishId === cook.dishId && c.date === data.date,
              ),
            }),
          );
        }
        if (!sameDay || data.index !== undefined) {
          const order = placeInDay(
            cooksOnDay(data.date).map((c) => c.id),
            id,
            data.index,
          );
          cook.date = data.date;
          order.forEach((cookId, position) => {
            findCook(cookId).position = position;
          });
        }
        return respond(store.views().cookCard(id)!);
      },
      async remove(id) {
        findCook(id);
        removeCookRows(id);
        return respond(undefined);
      },
    },

    days: {
      async get(date) {
        checkDate(date);
        return respond(store.views().daySheet(date, store.today()));
      },
      async setNote(date, input) {
        checkDate(date);
        const { text } = parse(DayNoteSet, input);
        rows.dayNotes = rows.dayNotes.filter((n) => n.date !== date);
        if (text === '') return respond(null);
        rows.dayNotes.push({ householdId: rows.household.id, date, text, updatedAt: store.now() });
        return respond({ date, text });
      },
      async moveNote(date, input) {
        checkDate(date);
        const { date: to } = parse(DayNoteMove, input);
        checkDate(to);
        const note = rows.dayNotes.find((n) => n.date === date) ?? notFound('note');
        if (to !== date) {
          enforce(checkMoveNote({ targetHasNote: rows.dayNotes.some((n) => n.date === to) }));
          note.date = to;
          note.updatedAt = store.now();
        }
        return respond({ date: note.date, text: note.text });
      },
      async removeNote(date) {
        checkDate(date);
        rows.dayNotes = rows.dayNotes.filter((n) => n.date !== date);
        return respond(undefined);
      },
    },

    feedback: {
      async set(cookId, personId, patch) {
        const data = parse(FeedbackPatch, patch);
        const cook = findCook(cookId);
        findPerson(personId);
        enforce(checkFeedbackAllowed(cook.date, store.today()));
        const i = rows.feedback.findIndex((f) => f.cookId === cookId && f.personId === personId);
        const current: FeedbackRow = rows.feedback[i] ?? {
          cookId,
          personId,
          stars: null,
          comment: '',
          madeIt: false,
          updatedAt: store.now(),
        };
        const next: FeedbackRow = {
          ...current,
          ...(data.stars !== undefined ? { stars: data.stars } : {}),
          ...(data.comment !== undefined ? { comment: data.comment } : {}),
          ...(data.madeIt !== undefined ? { madeIt: data.madeIt } : {}),
          updatedAt: store.now(),
        };
        if (isFeedbackEmpty(next)) {
          if (i !== -1) rows.feedback.splice(i, 1);
          return respond(null);
        }
        if (i === -1) rows.feedback.push(next);
        else rows.feedback[i] = next;
        return respond({
          personId,
          stars: next.stars,
          comment: next.comment,
          madeIt: next.madeIt,
        });
      },
    },

    photos: {
      async addToCook(cookId, file) {
        const cook = findCook(cookId);
        enforce(checkFeedbackAllowed(cook.date, store.today()));
        const photo = addPhoto({ cookId }, file);
        const url = store.blobUrls.get(photo.id)!;
        return respond({ id: photo.id, url, thumbUrl: url });
      },
      async remove(photoId) {
        if (!rows.photos.some((p) => p.id === photoId)) notFound('photo');
        removePhotoRow(photoId);
        return respond(undefined);
      },
    },

    ideas: {
      async get() {
        return respond(store.views().ideas(store.today()));
      },
    },

    suggestions: {
      async get() {
        return respond(store.views().suggestions(store.today()));
      },
    },

    stillToRate: {
      async get(personId) {
        return respond(store.views().stillToRate(personId, store.today()));
      },
    },

    // The fake keeps no usage log: only the parts built from rows are filled.
    internal: {
      async dash(days) {
        return respond(buildDash([], store.rows, store.today(), days));
      },
    },

    groceries: {
      async get() {
        return respond(store.views().groceries(store.today()));
      },
    },

    calendar: {
      async get() {
        return respond({ path: calendarToken ? calendarFeedPath(calendarToken) : null });
      },
      async newLink() {
        calendarToken = store.newId('calendar');
        return respond({ path: calendarFeedPath(calendarToken) });
      },
    },
    // The usage log (design section 5): the fake records nothing.
    usage: {
      async report() {},
    },
  };

  return api;
}
