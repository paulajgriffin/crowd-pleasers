/**
 * Archived dishes (design section 5, 6.1, 6.4, 6.5, 6.9, 7): archive and
 * restore, where archived dishes are left out, and the same on the fake Api.
 */
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { addDays } from '../../src/shared/dates';
import { DishDetail, DishListItem, ErrorBody, IdeasView } from '../../src/shared/types';
import { createFakeApi } from '../../src/web/api/fake';
import { createFakeStore } from '../../src/web/api/fake/store';
import { cook, dish } from '../../src/server/db/schema';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

const List = z.array(DishListItem);
const names = (body: unknown) => List.parse(body).map((d) => d.name);

/** A dish cooked a week ago with one rating, so it has history. */
function cookedDish(name: string, stars = 5) {
  const d = t.make.dish({ name });
  const p = t.make.person();
  const c = t.make.cook({ dishId: d.id, date: addDays(t.today, -7) });
  t.make.feedback({ cookId: c.id, personId: p.id, stars });
  return d;
}

describe('POST /api/dishes/:id/archive', () => {
  it('marks the dish archived and returns its detail with history kept', async () => {
    t = await createTestServer();
    const d = cookedDish('Ravioli');
    const res = await t.api('POST', `/dishes/${d.id}/archive`);
    expect(res.status).toBe(200);
    const detail = DishDetail.parse(res.body);
    expect(detail.archived).toBe(true);
    expect(detail.history).toHaveLength(1);
    expect(detail.stats.timesCooked).toBe(1);
    expect(t.db.select().from(dish).where(eq(dish.id, d.id)).get()?.archivedAt).toBeTruthy();
  });

  it('takes it off every day after today, and keeps today and past days', async () => {
    t = await createTestServer();
    const d = cookedDish('Ravioli');
    t.make.cook({ dishId: d.id, date: t.today });
    t.make.cook({ dishId: d.id, date: addDays(t.today, 1) });
    t.make.cook({ dishId: d.id, date: addDays(t.today, 9) });
    await t.api('POST', `/dishes/${d.id}/archive`);
    const dates = t.db
      .select({ date: cook.date })
      .from(cook)
      .where(eq(cook.dishId, d.id))
      .all()
      .map((r) => r.date)
      .sort();
    expect(dates).toEqual([addDays(t.today, -7), t.today]);
  });

  it('keeps its past cooks on the Plan', async () => {
    t = await createTestServer();
    const d = cookedDish('Ravioli');
    await t.api('POST', `/dishes/${d.id}/archive`);
    const from = addDays(t.today, -7);
    const plan = (await t.api('GET', `/plan?from=${from}&to=${from}`)).body as {
      days: { cooks: { dish: { id: string } }[] }[];
    };
    expect(plan.days[0]!.cooks.map((c) => c.dish.id)).toEqual([d.id]);
  });

  it('404s for an unknown dish', async () => {
    t = await createTestServer();
    expect((await t.api('POST', '/dishes/nope/archive')).status).toBe(404);
  });
});

describe('POST /api/dishes/:id/restore', () => {
  it('brings it back into the list', async () => {
    t = await createTestServer();
    const d = cookedDish('Ravioli');
    await t.api('POST', `/dishes/${d.id}/archive`);
    const res = await t.api('POST', `/dishes/${d.id}/restore`);
    expect(DishDetail.parse(res.body).archived).toBe(false);
    expect(names((await t.api('GET', '/dishes')).body)).toEqual(['Ravioli']);
  });
});

describe('Where archived dishes show', () => {
  it('the list leaves them out by default, lists only them, or puts them last', async () => {
    t = await createTestServer();
    const a = cookedDish('Ravioli');
    t.make.dish({ name: 'Risotto' });
    await t.api('POST', `/dishes/${a.id}/archive`);
    expect(names((await t.api('GET', '/dishes')).body)).toEqual(['Risotto']);
    expect(names((await t.api('GET', '/dishes?archived=only')).body)).toEqual(['Ravioli']);
    // Ravioli starts with the text like Risotto, but archived dishes come after.
    const last = List.parse((await t.api('GET', '/dishes?q=r&sort=relevance&archived=last')).body);
    expect(last.map((d) => [d.name, d.archived])).toEqual([
      ['Risotto', false],
      ['Ravioli', true],
    ]);
  });

  it('refuses an unknown archived filter', async () => {
    t = await createTestServer();
    expect((await t.api('GET', '/dishes?archived=maybe')).status).toBe(400);
  });

  it('Ideas leave them off every shelf', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'Ravioli' });
    const people = [t.make.person(), t.make.person(), t.make.person()];
    for (const [i, days] of [-60, -50, -40].entries()) {
      const c = t.make.cook({ dishId: d.id, date: addDays(t.today, days) });
      t.make.feedback({ cookId: c.id, personId: people[i]!.id, stars: 5 });
    }
    const onShelves = async () =>
      IdeasView.parse((await t.api('GET', '/ideas')).body).shelves.flatMap((s) =>
        s.dishes.map((x) => x.name),
      );
    expect(await onShelves()).toContain('Ravioli');
    await t.api('POST', `/dishes/${d.id}/archive`);
    expect(await onShelves()).toEqual([]);
  });

  it('putting an archived dish on a day restores it', async () => {
    t = await createTestServer();
    const d = cookedDish('Ravioli');
    await t.api('POST', `/dishes/${d.id}/archive`);
    const res = await t.api('POST', '/cooks', { dishId: d.id, date: addDays(t.today, 2) });
    expect(res.status).toBe(200);
    expect(DishDetail.parse((await t.api('GET', `/dishes/${d.id}`)).body).archived).toBe(false);
  });

  it('an archived dish keeps its name: a new dish cannot take it', async () => {
    t = await createTestServer();
    const d = cookedDish('Ravioli');
    await t.api('POST', `/dishes/${d.id}/archive`);
    const res = await t.api('POST', '/dishes', { name: ' ravioli ' });
    expect(res.status).toBe(409);
    expect(ErrorBody.parse(res.body).error.message).toBe(
      "There's an archived dish called “ravioli”. Restore it from Archived dishes.",
    );
  });
});

describe('Archive on the fake Api', () => {
  it('matches the server: off future days, out of the list, restored by planning', async () => {
    const store = createFakeStore();
    const api = createFakeApi(store);
    const today = store.today();
    const [first] = await api.dishes.list({ sort: 'name' });
    const id = first!.id;
    await api.cooks.create({ dishId: id, date: addDays(today, 20) }).catch(() => undefined);
    const detail = await api.dishes.archive(id);
    expect(detail.archived).toBe(true);
    expect(store.rows.cooks.some((c) => c.dishId === id && c.date > today)).toBe(false);
    expect((await api.dishes.list()).some((d) => d.id === id)).toBe(false);
    expect((await api.dishes.list({ archived: 'only' })).map((d) => d.id)).toEqual([id]);
    await expect(api.dishes.create({ name: first!.name })).rejects.toThrow(/archived dish/);
    await api.cooks.create({ dishId: id, date: addDays(today, 21) });
    expect((await api.dishes.get(id)).archived).toBe(false);
  });
});
