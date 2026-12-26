/**
 * Tags in the database (design section 5, Tags): a household's starter list,
 * and giving a dish its tags. The rules themselves are in shared/tags.ts.
 */
import { randomUUID } from 'node:crypto';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { assignTags, byTagOrder, normalizeTagName, starterTagRows } from '../shared/tags';
import type { TagGroup } from '../shared/types';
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
): { id: string; name: string; group: TagGroup; key: string | null }[] {
  // In the order they are shown: the groups' order, then the list's.
  const list = db
    .select({ id: tag.id, key: tag.key, name: tag.name, group: tag.group, position: tag.position })
    .from(tag)
    .where(eq(tag.householdId, householdId))
    .all()
    .sort(byTagOrder);
  const ids = new Set(assignTags(about, list));
  return list
    .filter((t) => ids.has(t.id))
    .map(({ id, name, group, key }) => ({ id, name, group, key }));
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

/** A dish that has never been given tags, with the tags the app's rules would give it. */
export interface Unassigned {
  id: string;
  householdId: string;
  name: string;
  archived: boolean;
  tags: { id: string; name: string }[];
}

/**
 * The dishes added before there were tags (design section 5, Tags, Dishes
 * added before tags): those never given any, by name, each with what the
 * rules would give it now. Changes nothing.
 */
export function unassignedDishes(db: DbOrTx): Unassigned[] {
  return db
    .select()
    .from(dish)
    .where(isNull(dish.tagsAssignedAt))
    .all()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((d) => ({
      id: d.id,
      householdId: d.householdId,
      name: d.name,
      archived: d.archivedAt !== null,
      tags: tagsFor(db, d.householdId, d),
    }));
}

/**
 * Give one such dish its tags, in one step. Returns false, and changes
 * nothing, when it has been given tags meanwhile (someone saved it in the app).
 */
export function assignIfUnassigned(db: Db, dishId: string, now: string): boolean {
  return db.transaction((tx) => {
    const row = tx.select().from(dish).where(eq(dish.id, dishId)).get();
    if (!row || row.tagsAssignedAt !== null) return false;
    // Tags it was given by hand since are kept, with the app's added to them.
    const had = tx
      .select({ tagId: dishTag.tagId })
      .from(dishTag)
      .where(eq(dishTag.dishId, dishId))
      .all()
      .map((r) => r.tagId);
    const given = tagsFor(tx, row.householdId, row).map((t) => t.id);
    setDishTags(tx, row.householdId, dishId, [...had, ...given]);
    tx.update(dish).set({ tagsAssignedAt: now }).where(eq(dish.id, dishId)).run();
    return true;
  });
}

// ---------------------------------------------------------------------------
// Dishes given their tags before there were diets to give, or before Gluten-free
// was read from the ingredients (design section 5, Tags, Dishes added before tags)

/** When the latest of these starter tags of the Diet group was made. Null when the household has none of them. */
function madeAt(db: DbOrTx, householdId: string, keys: readonly string[]): string | null {
  const made = db
    .select({ createdAt: tag.createdAt })
    .from(tag)
    .where(
      and(eq(tag.householdId, householdId), eq(tag.group, 'free'), inArray(tag.key, [...keys])),
    )
    .all()
    .map((t) => t.createdAt)
    .sort();
  return made.at(-1) ?? null;
}

/** When a household's list gained the diet tags (migration 0012). */
const dietsSince = (db: DbOrTx, householdId: string) =>
  madeAt(db, householdId, ['vegan', 'vegetarian', 'pescatarian']);

/** Since when the app has read Gluten-free from the ingredients for a household (migration 0013). */
const glutenFreeSince = (db: DbOrTx, householdId: string) =>
  madeAt(db, householdId, ['gluten-free']);

/** What a dish given its tags too early is owed: every diet, or Gluten-free alone. */
export type Owed = 'diets' | 'gluten-free';

function owed(
  db: DbOrTx,
  row: { householdId: string; tagsAssignedAt: string | null },
): Owed | null {
  const given = row.tagsAssignedAt;
  if (given === null) return null;
  const diets = dietsSince(db, row.householdId);
  if (diets !== null && given < diets) return 'diets';
  const glutenFree = glutenFreeSince(db, row.householdId);
  return glutenFree !== null && given < glutenFree ? 'gluten-free' : null;
}

/** The diet tags the rules would add to a dish: those it is owed and does not have. */
function dietsToAdd(
  db: DbOrTx,
  row: { id: string; householdId: string; name: string; recipe: Recipe | null },
  what: Owed,
): { id: string; name: string }[] {
  const has = new Set(
    db
      .select({ tagId: dishTag.tagId })
      .from(dishTag)
      .where(eq(dishTag.dishId, row.id))
      .all()
      .map((r) => r.tagId),
  );
  return tagsFor(db, row.householdId, row)
    .filter((t) => t.group === 'free' && !has.has(t.id))
    .filter((t) => what === 'diets' || t.key === 'gluten-free')
    .map(({ id, name }) => ({ id, name }));
}

/**
 * The dishes that got their tags before their household's list had diets
 * ('diets'), or since then and before the app read Gluten-free from the
 * ingredients ('gluten-free'): by name, each with the diet tags the rules would
 * add now. Changes nothing.
 */
export function dishesBeforeDiets(db: DbOrTx, what: Owed = 'diets'): Unassigned[] {
  return db
    .select()
    .from(dish)
    .where(isNotNull(dish.tagsAssignedAt))
    .all()
    .filter((d) => owed(db, d) === what)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((d) => ({
      id: d.id,
      householdId: d.householdId,
      name: d.name,
      archived: d.archivedAt !== null,
      tags: dietsToAdd(db, d, what),
    }));
}

/**
 * Give one such dish what it is owed, in one step: the tags it has are kept
 * and the diets added, and it is marked as given now, so it is not done twice.
 * Returns false, and changes nothing, when it is no longer such a dish.
 */
export function assignDietsIfBefore(db: Db, dishId: string, now: string): boolean {
  return db.transaction((tx) => {
    const row = tx.select().from(dish).where(eq(dish.id, dishId)).get();
    const what = row ? owed(tx, row) : null;
    if (!row || what === null) return false;
    for (const t of dietsToAdd(tx, row, what)) {
      tx.insert(dishTag).values({ dishId, tagId: t.id }).run();
    }
    tx.update(dish).set({ tagsAssignedAt: now }).where(eq(dish.id, dishId)).run();
    return true;
  });
}
