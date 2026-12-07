/**
 * A1 People and dishes (Phase 2). Design sections 6.7, 7.
 *
 * Household members: list, add, rename / edit notes, remove (only with no
 * feedback). Behaves exactly like the fake Api (src/web/api/fake).
 */
import { and, count, eq } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { checkRemovePerson } from '../../shared/rules';
import { PersonCreate, PersonUpdate, type Person } from '../../shared/types';
import type { AppEnv } from '../context';
import { feedback, person } from '../db/schema';
import { enforce, jsonBody, notFound } from '../errors';

type C = Context<AppEnv>;

/** The household's person row, or 404. */
function findPerson(c: C, id: string) {
  const { db, household } = c.var;
  return (
    db
      .select()
      .from(person)
      .where(and(eq(person.id, id), eq(person.householdId, household.id)))
      .get() ?? notFound('person')
  );
}

/** The person as the views draw them. */
function personView(c: C, id: string): Person {
  return (
    c.var
      .views()
      .people()
      .find((p) => p.id === id) ?? notFound('person')
  );
}

export function peopleRoutes() {
  const r = new Hono<AppEnv>();

  // List household members (design 6.7), in household order.
  r.get('/people', (c) => c.json(c.var.views().people()));

  // Add a person: PersonCreate.
  r.post('/people', async (c) => {
    const data = await jsonBody(c, PersonCreate);
    const id = c.var.newId();
    c.var.db
      .insert(person)
      .values({
        id,
        householdId: c.var.household.id,
        name: data.name,
        notes: data.notes ?? '',
        createdAt: c.var.now(),
      })
      .run();
    c.var.usage.record('person_added', { subjectPersonId: id });
    return c.json(personView(c, id), 201);
  });

  // Rename / edit notes: PersonUpdate.
  r.patch('/people/:id', async (c) => {
    const data = await jsonBody(c, PersonUpdate);
    const row = findPerson(c, c.req.param('id'));
    const set: Partial<typeof person.$inferInsert> = {};
    if (data.name !== undefined) set.name = data.name;
    if (data.notes !== undefined) set.notes = data.notes;
    if (Object.keys(set).length > 0) {
      c.var.db.update(person).set(set).where(eq(person.id, row.id)).run();
      c.var.usage.record('person_edited', { subjectPersonId: row.id });
    }
    return c.json(personView(c, row.id));
  });

  // Remove; refused (rule) once they have feedback.
  r.delete('/people/:id', (c) => {
    const row = findPerson(c, c.req.param('id'));
    const { db } = c.var;
    db.transaction((tx) => {
      const given = tx
        .select({ n: count() })
        .from(feedback)
        .where(eq(feedback.personId, row.id))
        .get();
      enforce(checkRemovePerson(given?.n ?? 0));
      tx.delete(person).where(eq(person.id, row.id)).run();
    });
    c.var.usage.record('person_removed', { subjectPersonId: row.id });
    return c.body(null, 204);
  });

  return r;
}
