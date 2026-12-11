/**
 * Tags in the database (design section 5, Tags): a household's starter list,
 * and giving a dish its tags. The rules themselves are in shared/tags.ts.
 */
import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { assignTags, normalizeTagName, starterTagRows } from '../shared/tags';
import type { Recipe } from '../shared/types';
import type { Db } from './db/client';
import { dish, dishTag, tag } from './db/schema';

/** A database, or a transaction on one. */
export type DbOrTx = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

/** Give a household the starter list. For a household that has no tags yet. */
export function insertStarterTags(db: DbOrTx, householdId: string, now: string): void {
  for (const row of starterTagRows(householdId, () => randomUUID(), now)) {
    db.insert(tag)
      .values({ ...row, nameKey: normalizeTagName(row.name) })
      .run();
  }
}

/** Replace a dish's tags with these; ids that are not on the household's list are ignored. */
export function setDishTags(
  db: DbOrTx,
  householdId: string,
  dishId: string,
  tagIds: readonly string[],
): number {
  const known =
    tagIds.length === 0
      ? []
      : db
          .select({ id: tag.id })
          .from(tag)
          .where(and(eq(tag.householdId, householdId), inArray(tag.id, [...new Set(tagIds)])))
          .all();
  db.delete(dishTag).where(eq(dishTag.dishId, dishId)).run();
  for (const { id } of known) db.insert(dishTag).values({ dishId, tagId: id }).run();
  return known.length;
}

/** The tags the app's rules give a dish, of those on the household's list. */
export function tagsFor(
  db: DbOrTx,
  householdId: string,
  about: { name: string; recipe: Recipe | null },
): { id: string; name: string }[] {
  const list = db
    .select({ id: tag.id, key: tag.key, name: tag.name })
    .from(tag)
    .where(eq(tag.householdId, householdId))
    .all();
  const ids = new Set(assignTags(about, list));
  return list.filter((t) => ids.has(t.id));
}

/**
 * Give a dish its tags by the app's rules, once (design section 5, Tags, Given
 * when a dish is added), and note when. Returns the tags given.
 */
export function assignDishTags(
  db: DbOrTx,
  householdId: string,
  dishId: string,
  about: { name: string; recipe: Recipe | null },
  now: string,
): { id: string; name: string }[] {
  const given = tagsFor(db, householdId, about);
  setDishTags(
    db,
    householdId,
    dishId,
    given.map((t) => t.id),
  );
  db.update(dish).set({ tagsAssignedAt: now }).where(eq(dish.id, dishId)).run();
  return given;
}
