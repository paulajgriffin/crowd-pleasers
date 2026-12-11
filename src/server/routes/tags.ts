/**
 * Tags (design section 5, Tags; 6.7): the household's list. Add one to a
 * group, rename one, remove one (it comes off every dish). A name is unique
 * across the whole list, ignoring case. Behaves exactly like the fake Api.
 */
import { and, count, eq, ne } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import {
  duplicateTagNameMessage,
  nextTagPosition,
  normalizeTagName,
  starterKeyFor,
} from '../../shared/tags';
import { TagCreate, TagUpdate, type Tag } from '../../shared/types';
import type { AppEnv } from '../context';
import { dishTag, tag } from '../db/schema';
import { HttpError, jsonBody, notFound } from '../errors';

type C = Context<AppEnv>;

function findTag(c: C, id: string) {
  const { db, household } = c.var;
  return (
    db
      .select()
      .from(tag)
      .where(and(eq(tag.id, id), eq(tag.householdId, household.id)))
      .get() ?? notFound('tag')
  );
}

function tagView(c: C, id: string): Tag {
  return (
    c.var
      .views()
      .tagList()
      .flatMap((g) => g.tags)
      .find((t) => t.id === id) ?? notFound('tag')
  );
}

/** Refuse a name another tag on the list already has, in whichever group. */
function assertUniqueName(c: C, name: string, exceptId?: string) {
  const { db, household } = c.var;
  const clash = db
    .select({ id: tag.id })
    .from(tag)
    .where(
      and(
        eq(tag.householdId, household.id),
        eq(tag.nameKey, normalizeTagName(name)),
        exceptId ? ne(tag.id, exceptId) : undefined,
      ),
    )
    .get();
  if (clash) throw new HttpError('conflict', duplicateTagNameMessage(name));
}

export function tagsRoutes() {
  const r = new Hono<AppEnv>();

  // The household's list: every group in order → TagList.
  r.get('/tags', (c) => c.json(c.var.views().tagList()));

  // Add a tag to a group: TagCreate → Tag. A starter tag's name, in its group,
  // is that starter tag again, so the app gives it once more.
  r.post('/tags', async (c) => {
    const data = await jsonBody(c, TagCreate);
    assertUniqueName(c, data.name);
    const { db, household } = c.var;
    const id = c.var.newId();
    const key = starterKeyFor(data.group, data.name);
    const position = nextTagPosition(
      db
        .select({ group: tag.group, position: tag.position })
        .from(tag)
        .where(eq(tag.householdId, household.id))
        .all(),
      data.group,
    );
    db.insert(tag)
      .values({
        id,
        householdId: household.id,
        group: data.group,
        name: data.name,
        nameKey: normalizeTagName(data.name),
        key,
        position,
        createdAt: c.var.now(),
      })
      .run();
    c.var.usage.record('tag_added', undefined, { group: data.group, starter: key !== null });
    return c.json(tagView(c, id), 201);
  });

  // Rename: TagUpdate → Tag. A starter tag stays the app's to give.
  r.patch('/tags/:id', async (c) => {
    const data = await jsonBody(c, TagUpdate);
    const row = findTag(c, c.req.param('id'));
    assertUniqueName(c, data.name, row.id);
    if (data.name !== row.name) {
      c.var.db
        .update(tag)
        .set({ name: data.name, nameKey: normalizeTagName(data.name) })
        .where(eq(tag.id, row.id))
        .run();
      c.var.usage.record('tag_renamed', undefined, {
        group: row.group,
        starter: row.key !== null,
      });
    }
    return c.json(tagView(c, row.id));
  });

  // Remove: it comes off every dish, and the app stops giving it.
  r.delete('/tags/:id', (c) => {
    const row = findTag(c, c.req.param('id'));
    const { db } = c.var;
    const dishes = db.transaction((tx) => {
      const had = tx.select({ n: count() }).from(dishTag).where(eq(dishTag.tagId, row.id)).get();
      tx.delete(dishTag).where(eq(dishTag.tagId, row.id)).run();
      tx.delete(tag).where(eq(tag.id, row.id)).run();
      return had?.n ?? 0;
    });
    c.var.usage.record('tag_removed', undefined, {
      group: row.group,
      starter: row.key !== null,
      dishes,
    });
    return c.body(null, 204);
  });

  return r;
}
