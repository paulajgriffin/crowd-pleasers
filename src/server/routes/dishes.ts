/**
 * A1 People and dishes (Phase 2). Design sections 6.4–6.6, 7, 9 (link preview).
 *
 * Behaves exactly like the fake Api (src/web/api/fake), with one difference
 * the fake cannot have: `photoFromUrl` is downloaded (safely, see
 * ../fetch-guard) and stored like an upload. If that download fails the dish
 * is still saved, without the photo. A link to a site not seen before also
 * gets that site's icon looked up (../site-icons, design section 5).
 */
import { and, eq, gt, inArray, ne, or } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import type { z } from 'zod';
import {
  checkDeleteDish,
  checkDishLink,
  duplicateDishNameMessage,
  linkKey,
  normalizeDishName,
  siteKey,
} from '../../shared/rules';
import { hasRecipeText } from '../../shared/recipe';
import {
  DishCreate,
  DishQuery,
  DishUpdate,
  LinkPreviewRequest,
  type Dish,
} from '../../shared/types';
import type { AppEnv } from '../context';
import type { Db } from '../db/client';
import { cook, dish, feedback, feedItem, photo } from '../db/schema';
import { enforce, HttpError, jsonBody, notFound, parse } from '../errors';
import { fetchImage } from '../fetch-guard';
import { fetchLinkPreview } from '../link-preview';
import { readUpload } from '../photos';
import { ensureSiteIcon } from '../site-icons';
import { assignDishTags, setDishTags } from '../tags';

type C = Context<AppEnv>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type DishInput = z.output<typeof DishUpdate>;

function findDish(c: C, id: string) {
  const { db, household } = c.var;
  return (
    db
      .select()
      .from(dish)
      .where(and(eq(dish.id, id), eq(dish.householdId, household.id)))
      .get() ?? notFound('dish')
  );
}

function dishView(c: C, id: string): Dish {
  return c.var.views().dish(id) ?? notFound('dish');
}

function duplicateName(name: string, archived = false): HttpError {
  return new HttpError('conflict', duplicateDishNameMessage(name, archived));
}

/** Refuse a name another dish in the household already has (ignoring case and spaces). */
function assertUniqueName(c: C, name: string, exceptId?: string) {
  const { db, household } = c.var;
  const clash = db
    .select({ id: dish.id, archivedAt: dish.archivedAt })
    .from(dish)
    .where(
      and(
        eq(dish.householdId, household.id),
        eq(dish.nameKey, normalizeDishName(name)),
        exceptId ? ne(dish.id, exceptId) : undefined,
      ),
    )
    .get();
  if (clash) throw duplicateName(name, clash.archivedAt !== null);
}

function isUniqueViolation(e: unknown): boolean {
  const code = (x: unknown) => (x as { code?: string } | null)?.code;
  return (
    code(e) === 'SQLITE_CONSTRAINT_UNIQUE' ||
    code((e as { cause?: unknown } | null)?.cause) === 'SQLITE_CONSTRAINT_UNIQUE'
  );
}

/** The columns a create or edit writes; only fields that were sent. */
function dishFields(input: DishInput) {
  const set: Partial<typeof dish.$inferInsert> = {};
  if (input.name !== undefined) {
    set.name = input.name.trim();
    set.nameKey = normalizeDishName(input.name);
  }
  if (input.linkUrl !== undefined) set.linkUrl = input.linkUrl;
  if (input.cookbookTitle !== undefined) set.cookbookTitle = input.cookbookTitle;
  if (input.cookbookPage !== undefined) set.cookbookPage = input.cookbookPage;
  if (input.recipe !== undefined) set.recipe = input.recipe;
  if (input.notes !== undefined) set.notes = input.notes;
  return set;
}

/** The dish's own photo row, if any. */
function dishPhotoRow(c: C, dishId: string) {
  return c.var.db.select().from(photo).where(eq(photo.dishId, dishId)).get();
}

/**
 * Download a link-preview image and store its files under a new photo id.
 * Returns null (and stores nothing) when it cannot be fetched or read.
 */
async function storePhotoFromUrl(c: C, url: string): Promise<string | null> {
  const id = c.var.newId();
  try {
    const image = await fetchImage(url);
    await c.var.photos.save(id, image.body);
    return id;
  } catch {
    await c.var.photos.remove(id).catch(() => {});
    return null;
  }
}

/**
 * Before a save: download the link-preview photo, if any, and look up the
 * site icon of a new link, side by side. Returns the stored photo's id.
 */
async function beforeSave(
  c: C,
  data: { photoFromUrl?: string | null; linkUrl?: string | null },
): Promise<string | null> {
  const { db, photos, household } = c.var;
  const [photoId] = await Promise.all([
    data.photoFromUrl ? storePhotoFromUrl(c, data.photoFromUrl) : null,
    ensureSiteIcon(
      {
        db,
        photos,
        householdId: household.id,
        now: c.var.now,
        newId: c.var.newId,
        find: c.var.findSiteIcon,
      },
      data.linkUrl,
    ),
  ]);
  return photoId;
}

/**
 * Write a dish (create or edit) and, optionally, its new photo in one
 * transaction. The old dish photo's files are removed after it commits; the
 * new photo's files are removed if it does not.
 */
async function writeDish(
  c: C,
  write: (tx: Tx) => string,
  name: string | undefined,
  newPhoto: { id: string; sourceUrl: string | null } | null,
): Promise<string> {
  const { db, household } = c.var;
  let dishId: string;
  let replaced: string | null = null;
  try {
    dishId = db.transaction((tx) => {
      const id = write(tx);
      if (newPhoto) {
        const old = tx.select().from(photo).where(eq(photo.dishId, id)).get();
        if (old) {
          tx.delete(photo).where(eq(photo.id, old.id)).run();
          replaced = old.id;
        }
        tx.insert(photo)
          .values({
            id: newPhoto.id,
            householdId: household.id,
            cookId: null,
            dishId: id,
            sourceUrl: newPhoto.sourceUrl,
            createdAt: c.var.now(),
          })
          .run();
      }
      return id;
    });
  } catch (e) {
    if (newPhoto) await c.var.photos.remove(newPhoto.id);
    // Another save took the name between our check and the write.
    if (name !== undefined && isUniqueViolation(e)) throw duplicateName(name);
    throw e;
  }
  if (replaced) await c.var.photos.remove(replaced);
  return dishId;
}

/** Is this link a new recipe's (Discover, design section 5)? Matched as "saved" is. */
function isNewRecipeLink(c: C, link: string | null | undefined): boolean {
  const key = linkKey(link);
  if (key === null) return false;
  const { db, household } = c.var;
  return db
    .select({ url: feedItem.url })
    .from(feedItem)
    .where(eq(feedItem.householdId, household.id))
    .all()
    .some((item) => linkKey(item.url) === key);
}

export function dishesRoutes() {
  const r = new Hono<AppEnv>();

  // List or search: DishQuery (q, sort, archived, and the filter) → DishListItem[].
  r.get('/dishes', (c) => {
    // The filter's lists are repeated parameters: ?tag=a&tag=b&course=Side.
    const many = (name: string) => {
      const values = c.req.queries(name) ?? [];
      return values.length > 0 ? values : undefined;
    };
    const query = parse(DishQuery, {
      q: c.req.query('q'),
      sort: c.req.query('sort'),
      archived: c.req.query('archived'),
      tags: many('tag'),
      courses: many('course'),
      cuisines: many('cuisine'),
      methods: many('method'),
      diets: many('diet'),
    });
    return c.json(c.var.views().dishList(query));
  });

  // Create: DishCreate (optional photoFromUrl) → Dish; conflict on duplicate name,
  // invalid for a link that is not a web address (design section 7).
  r.post('/dishes', async (c) => {
    const data = await jsonBody(c, DishCreate);
    enforce(checkDishLink(data.linkUrl));
    assertUniqueName(c, data.name);
    const photoId = await beforeSave(c, data);
    let tagCount = 0;
    const id = await writeDish(
      c,
      (tx) => {
        const now = c.var.now();
        const id = c.var.newId();
        const hid = c.var.household.id;
        tx.insert(dish)
          .values({
            id,
            householdId: c.var.household.id,
            name: data.name.trim(),
            nameKey: normalizeDishName(data.name),
            linkUrl: null,
            cookbookTitle: null,
            cookbookPage: null,
            recipe: null,
            notes: null,
            ...dishFields(data),
            createdAt: now,
            updatedAt: now,
            tagsAssignedAt: now,
          })
          .run();
        // Its tags, once (design section 5, Tags): the ones the form showed, or
        // for a dish added without the form, the ones the app's rules give.
        tagCount =
          data.tagIds !== undefined
            ? setDishTags(tx, hid, id, data.tagIds)
            : assignDishTags(
                tx,
                hid,
                id,
                { name: data.name.trim(), recipe: data.recipe ?? null },
                now,
              ).length;
        return id;
      },
      data.name,
      photoId ? { id: photoId, sourceUrl: data.photoFromUrl ?? null } : null,
    );
    c.var.usage.record(
      'dish_created',
      { dishId: id },
      {
        hasLink: data.linkUrl != null,
        hasRecipe: hasRecipeText(data.recipe),
        fromDiscover: isNewRecipeLink(c, data.linkUrl),
        tags: tagCount,
      },
    );
    return c.json(dishView(c, id), 201);
  });

  // DishDetail.
  r.get('/dishes/:id', (c) => {
    return c.json(c.var.views().dishDetail(c.req.param('id')) ?? notFound('dish'));
  });

  // Edit: DishUpdate → Dish; the same refusals as create.
  r.patch('/dishes/:id', async (c) => {
    const data = await jsonBody(c, DishUpdate);
    const row = findDish(c, c.req.param('id'));
    enforce(checkDishLink(data.linkUrl));
    if (data.name !== undefined) assertUniqueName(c, data.name, row.id);
    const photoId = await beforeSave(c, data);
    await writeDish(
      c,
      (tx) => {
        tx.update(dish)
          .set({ ...dishFields(data), updatedAt: c.var.now() })
          .where(eq(dish.id, row.id))
          .run();
        // Only the household changes a dish's tags once it is added (design section 5, Tags).
        if (data.tagIds !== undefined) setDishTags(tx, c.var.household.id, row.id, data.tagIds);
        return row.id;
      },
      data.name,
      photoId ? { id: photoId, sourceUrl: data.photoFromUrl ?? null } : null,
    );
    c.var.usage.record('dish_edited', { dishId: row.id });
    return c.json(dishView(c, row.id));
  });

  // Delete; refused (rule) once cooked; takes untouched cooks and its photo.
  r.delete('/dishes/:id', async (c) => {
    const row = findDish(c, c.req.param('id'));
    enforce(checkDeleteDish(c.var.views().dishStatsOf(row.id).timesCooked));
    const { db } = c.var;
    const removed = db.transaction((tx) => {
      const cooks = tx
        .select({ id: cook.id, date: cook.date })
        .from(cook)
        .where(eq(cook.dishId, row.id))
        .all();
      const cookIds = cooks.map((r) => r.id);
      // Its own photo, and any on its cooks (an uncounted cook has none, but be thorough).
      const ids = tx
        .select({ id: photo.id })
        .from(photo)
        .where(
          cookIds.length > 0
            ? or(eq(photo.dishId, row.id), inArray(photo.cookId, cookIds))
            : eq(photo.dishId, row.id),
        )
        .all()
        .map((p) => p.id);
      if (ids.length > 0) tx.delete(photo).where(inArray(photo.id, ids)).run();
      if (cookIds.length > 0) {
        tx.delete(feedback).where(inArray(feedback.cookId, cookIds)).run();
        tx.delete(cook).where(inArray(cook.id, cookIds)).run();
      }
      tx.delete(dish).where(eq(dish.id, row.id)).run();
      return { photoIds: ids, cooks };
    });
    await Promise.all(removed.photoIds.map((id) => c.var.photos.remove(id)));
    // Its untouched planned days went with it: changes too.
    for (const k of removed.cooks) {
      c.var.usage.record('cook_removed', { cookId: k.id, dishId: row.id, planDate: k.date });
    }
    c.var.usage.record('dish_deleted', { dishId: row.id });
    return c.body(null, 204);
  });

  // Archive (design section 5): takes it off every day after today → DishDetail.
  // Those cooks have no activity (feedback and photos need the day to have come).
  r.post('/dishes/:id/archive', (c) => {
    const row = findDish(c, c.req.param('id'));
    const { db, today } = c.var;
    const takenOff = db.transaction((tx) => {
      // isTakenOffByArchive(date, today): date > today.
      const cooks = tx
        .delete(cook)
        .where(and(eq(cook.dishId, row.id), gt(cook.date, today)))
        .returning({ id: cook.id, date: cook.date })
        .all();
      if (row.archivedAt === null) {
        tx.update(dish).set({ archivedAt: c.var.now() }).where(eq(dish.id, row.id)).run();
      }
      return cooks;
    });
    c.var.usage.record('dish_archived', { dishId: row.id });
    // The days it came off are changes too.
    for (const k of takenOff) {
      c.var.usage.record('cook_removed', { cookId: k.id, dishId: row.id, planDate: k.date });
    }
    return c.json(c.var.views().dishDetail(row.id)!);
  });

  // Restore → DishDetail.
  r.post('/dishes/:id/restore', (c) => {
    const row = findDish(c, c.req.param('id'));
    c.var.db.update(dish).set({ archivedAt: null }).where(eq(dish.id, row.id)).run();
    c.var.usage.record('dish_restored', { dishId: row.id });
    return c.json(c.var.views().dishDetail(row.id)!);
  });

  // Upload or replace the dish's own photo (multipart field `file`) → Photo.
  r.put('/dishes/:id/photo', async (c) => {
    const row = findDish(c, c.req.param('id'));
    const image = await readUpload(c);
    const id = c.var.newId();
    await c.var.photos.save(id, image);
    await writeDish(c, () => row.id, undefined, { id, sourceUrl: null });
    c.var.usage.record('dish_photo_set', { dishId: row.id });
    return c.json(dishView(c, row.id).photo ?? notFound('photo'));
  });

  // Remove the dish's own photo.
  r.delete('/dishes/:id/photo', async (c) => {
    const row = findDish(c, c.req.param('id'));
    const own = dishPhotoRow(c, row.id);
    if (own) {
      c.var.db.delete(photo).where(eq(photo.id, own.id)).run();
      await c.var.photos.remove(own.id);
      c.var.usage.record('dish_photo_removed', { dishId: row.id });
    }
    return c.body(null, 204);
  });

  // LinkPreviewRequest → LinkPreview; never errors for an unreadable page.
  r.post('/link-preview', async (c) => {
    const { url } = await jsonBody(c, LinkPreviewRequest);
    const preview = await fetchLinkPreview(url);
    // It changes nothing, but it is how a recipe gets in: the site and what came back.
    const host = siteKey(url);
    if (host) {
      c.var.usage.record('link_preview', undefined, {
        host,
        result: preview.recipe ? 'recipe' : preview.title ? 'name' : 'nothing',
      });
    }
    return c.json(preview);
  });

  return r;
}
