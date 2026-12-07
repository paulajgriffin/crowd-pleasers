/**
 * A2 Plan and cooks: GET /plan, POST/GET/PATCH/DELETE /cooks (design 6.1, 6.3, 7).
 * Every success body is validated against the contract; errors must match the
 * fake Api's codes and messages so the e2e specs pass against either.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { addDays, dayState } from '../../src/shared/dates';
import { buildFixtures } from '../../src/shared/fixtures';
import { CookCard, CookSummary, DayNote, ErrorBody, PlanView } from '../../src/shared/types';
import { createViews, serverPhotoUrls } from '../../src/shared/views';
import { MAX_PLAN_DAYS } from '../../src/server/routes/plan';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

const TODAY = '2026-11-10';

function expectError(
  res: { status: number; body: unknown },
  status: number,
  code: string,
  message?: string,
) {
  expect(res.status).toBe(status);
  const { error } = ErrorBody.parse(res.body);
  expect(error.code).toBe(code);
  if (message !== undefined) expect(error.message).toBe(message);
}

const planOf = async (from: string, to: string) => {
  const res = await t.api('GET', `/plan?from=${from}&to=${to}`);
  expect(res.status).toBe(200);
  return PlanView.parse(res.body);
};

describe('GET /plan', () => {
  it('lists every date in the range, empty days included, cooks in the day’s order', async () => {
    t = await createTestServer();
    const soup = t.make.dish({ name: 'Soup' });
    const cake = t.make.dish({ name: 'Cake' });
    const rav = t.make.dish({ name: 'Ravioli' });
    // Inserted out of order: the plan follows position, not insertion or created_at.
    t.make.cook({
      dishId: cake.id,
      date: TODAY,
      position: 1,
      createdAt: '2026-11-09T09:00:00.000Z',
    });
    t.make.cook({
      dishId: soup.id,
      date: TODAY,
      position: 0,
      createdAt: '2026-11-09T10:00:00.000Z',
    });
    t.make.cook({ dishId: rav.id, date: addDays(TODAY, 3) });
    t.make.cook({ dishId: rav.id, date: addDays(TODAY, 30) }); // outside the range

    const plan = await planOf(TODAY, addDays(TODAY, 6));
    expect(plan.today).toBe(TODAY);
    expect(plan.days.map((d) => d.date)).toEqual(
      [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(TODAY, n)),
    );
    expect(plan.days[0]!.cooks.map((c) => c.dish.name)).toEqual(['Soup', 'Cake']);
    expect(plan.days[1]!.cooks).toEqual([]);
    expect(plan.days[3]!.cooks.map((c) => c.dish.name)).toEqual(['Ravioli']);
    expect(plan.days.flatMap((d) => d.cooks)).toHaveLength(3);
  });

  it('a one-day range and the longest allowed range both work', async () => {
    t = await createTestServer();
    expect((await planOf(TODAY, TODAY)).days).toHaveLength(1);
    const long = await planOf(TODAY, addDays(TODAY, MAX_PLAN_DAYS - 1));
    expect(long.days).toHaveLength(MAX_PLAN_DAYS);
  });

  it('refuses missing, malformed and impossible dates, backwards and over-long ranges', async () => {
    t = await createTestServer();
    const bad = 'Expected a date like 2026-11-10.';
    expectError(await t.api('GET', '/plan'), 400, 'invalid', bad);
    expectError(await t.api('GET', `/plan?from=${TODAY}`), 400, 'invalid', bad);
    expectError(await t.api('GET', `/plan?from=Nov10&to=${TODAY}`), 400, 'invalid', bad);
    expectError(await t.api('GET', `/plan?from=2026-02-30&to=2026-03-02`), 400, 'invalid', bad);
    expectError(
      await t.api('GET', `/plan?from=${TODAY}&to=${addDays(TODAY, -1)}`),
      400,
      'invalid',
      'The end date must be on or after the start date.',
    );
    expectError(
      await t.api('GET', `/plan?from=${TODAY}&to=${addDays(TODAY, MAX_PLAN_DAYS)}`),
      400,
      'invalid',
    );
  });

  it('a past cook with no activity is reported with no feedback and uncounted', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const quiet = t.make.cook({ date: addDays(TODAY, -2) });
    const rated = t.make.cook({ date: addDays(TODAY, -1) });
    t.make.feedback({ cookId: rated.id, personId: p.id, stars: 4, madeIt: true });
    const plan = await planOf(addDays(TODAY, -2), TODAY);
    const [q] = plan.days[0]!.cooks;
    const [r] = plan.days[1]!.cooks;
    expect(q!.id).toBe(quiet.id);
    expect(q!.stats).toEqual({
      average: null,
      ratingCount: 0,
      commentCount: 0,
      photoCount: 0,
      madeBy: [],
      hasActivity: false,
    });
    expect(r!.stats).toMatchObject({ average: 4, ratingCount: 1, hasActivity: true });
    expect(r!.stats.madeBy.map((m) => m.id)).toEqual([p.id]);
  });

  it('matches the fake for the seeded fixtures', async () => {
    t = await createTestServer({ seed: true });
    const fixtures = buildFixtures(t.today, { timezone: t.household.timezone });
    const fake = createViews(
      { ...fixtures, household: t.household, photos: [], sites: [] },
      serverPhotoUrls,
    );
    const from = addDays(t.today, -21);
    const to = addDays(t.today, 13);
    expect(await planOf(from, to)).toEqual(fake.plan(from, to, t.today));
    for (const c of fixtures.cooks) {
      const res = await t.api('GET', `/cooks/${c.id}`);
      expect(CookSummary.parse(res.body)).toEqual(fake.cookSummary(c.id));
    }
  });
});

describe('POST /cooks', () => {
  it('puts a dish on a day and returns its card', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'Burgers' });
    const res = await t.api('POST', '/cooks', { dishId: d.id, date: addDays(TODAY, 1) });
    expect(res.status).toBe(200);
    const card = CookCard.parse(res.body);
    expect(card).toMatchObject({ date: addDays(TODAY, 1), dish: { id: d.id, name: 'Burgers' } });
    expect(card.stats.hasActivity).toBe(false);
    const plan = await planOf(addDays(TODAY, 1), addDays(TODAY, 1));
    expect(plan.days[0]!.cooks.map((c) => c.id)).toEqual([card.id]);
  });

  it('adds after the ones already on the day', async () => {
    t = await createTestServer();
    const first = t.make.cook({ createdAt: '2026-01-01T00:00:00.000Z' });
    const d = t.make.dish();
    const card = CookCard.parse(
      (await t.api('POST', '/cooks', { dishId: d.id, date: TODAY })).body,
    );
    const plan = await planOf(TODAY, TODAY);
    expect(plan.days[0]!.cooks.map((c) => c.id)).toEqual([first.id, card.id]);
  });

  it('allows past days, to log something unplanned', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const res = await t.api('POST', '/cooks', { dishId: d.id, date: addDays(TODAY, -40) });
    expect(res.status).toBe(200);
    expect(CookCard.parse(res.body).date).toBe(addDays(TODAY, -40));
  });

  it('refuses the same dish twice on one day, but allows it on another day', async () => {
    t = await createTestServer();
    const c = t.make.cook();
    expectError(
      await t.api('POST', '/cooks', { dishId: c.dishId, date: c.date }),
      409,
      'conflict',
      'That dish is already on this day.',
    );
    const other = await t.api('POST', '/cooks', { dishId: c.dishId, date: addDays(c.date, 1) });
    expect(other.status).toBe(200);
  });

  it('refuses an unknown dish and invalid bodies', async () => {
    t = await createTestServer();
    expectError(
      await t.api('POST', '/cooks', { dishId: 'nope', date: TODAY }),
      404,
      'not_found',
      'That dish no longer exists.',
    );
    const d = t.make.dish();
    expectError(
      await t.api('POST', '/cooks', { dishId: d.id, date: '11/10/2026' }),
      400,
      'invalid',
      'Expected YYYY-MM-DD',
    );
    expectError(await t.api('POST', '/cooks', { date: TODAY }), 400, 'invalid');
    expectError(
      await t.api('POST', '/cooks', { dishId: d.id, date: '2026-13-01' }),
      400,
      'invalid',
    );
    const raw = await t.app.request('/api/cooks', { method: 'POST', body: 'not json' });
    expect(raw.status).toBe(400);
    expect((await planOf(TODAY, TODAY)).days[0]!.cooks).toEqual([]);
  });
});

describe('GET /cooks/:id', () => {
  it('returns the summary: feedback in household order, photos, made by', async () => {
    t = await createTestServer();
    const penny = t.make.person({ name: 'Penny' });
    const theo = t.make.person({ name: 'Theo' });
    t.make.person({ name: 'Hana' }); // left nothing
    const c = t.make.cook({ date: addDays(TODAY, -1) });
    t.make.feedback({ cookId: c.id, personId: theo.id, stars: 5, comment: 'More please' });
    t.make.feedback({ cookId: c.id, personId: penny.id, stars: 4, madeIt: true });
    const ph = await t.make.photo({ cookId: c.id }, { withFiles: false });

    const res = await t.api('GET', `/cooks/${c.id}`);
    expect(res.status).toBe(200);
    const s = CookSummary.parse(res.body);
    expect(s.feedback.map((f) => f.person.name)).toEqual(['Penny', 'Theo']);
    expect(s.feedback[1]).toMatchObject({ stars: 5, comment: 'More please', madeIt: false });
    expect(s.stats).toMatchObject({ average: 4.5, ratingCount: 2, commentCount: 1, photoCount: 1 });
    expect(s.stats.madeBy).toEqual([{ id: penny.id, name: 'Penny' }]);
    expect(s.photos).toEqual([
      { id: ph.id, url: `/photos/${ph.id}.jpg`, thumbUrl: `/photos/${ph.id}-thumb.jpg` },
    ]);
  });

  it('404s for an unknown cook', async () => {
    t = await createTestServer();
    expectError(
      await t.api('GET', '/cooks/nope'),
      404,
      'not_found',
      'That dish on that day no longer exists.',
    );
  });
});

describe('PATCH /cooks/:id (move)', () => {
  const move = (id: string, date: string) => t.api('PATCH', `/cooks/${id}`, { date });

  it('moving to the same day is a no-op, even with activity', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const c = t.make.cook({ date: TODAY });
    t.make.feedback({ cookId: c.id, personId: p.id, stars: 3 });
    const res = await move(c.id, TODAY);
    expect(res.status).toBe(200);
    expect(CookCard.parse(res.body)).toMatchObject({ id: c.id, date: TODAY });
  });

  it('moves a cook without activity to any day, future included', async () => {
    t = await createTestServer();
    const c = t.make.cook({ date: addDays(TODAY, -3) });
    const res = await move(c.id, addDays(TODAY, 5));
    expect(res.status).toBe(200);
    expect(CookCard.parse(res.body)).toMatchObject({ id: c.id, date: addDays(TODAY, 5) });
    const plan = await planOf(addDays(TODAY, -3), addDays(TODAY, 5));
    expect(plan.days[0]!.cooks).toEqual([]);
    expect(plan.days.at(-1)!.cooks.map((x) => x.id)).toEqual([c.id]);
  });

  it('refuses a move onto a day that already has the dish', async () => {
    t = await createTestServer();
    const c = t.make.cook({ date: TODAY });
    t.make.cook({ dishId: c.dishId, date: addDays(TODAY, 2) });
    expectError(
      await move(c.id, addDays(TODAY, 2)),
      409,
      'conflict',
      'That dish is already on that day.',
    );
    expect(CookSummary.parse((await t.api('GET', `/cooks/${c.id}`)).body).date).toBe(TODAY);
  });

  it('refuses moving a cook with feedback to a future day', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const c = t.make.cook({ date: TODAY });
    t.make.feedback({ cookId: c.id, personId: p.id, comment: 'Too salty' });
    expectError(
      await move(c.id, addDays(TODAY, 1)),
      422,
      'rule',
      'A dish that already has feedback cannot move to a future day.',
    );
  });

  it('a photo alone is activity: a photo-only cook cannot move to the future', async () => {
    t = await createTestServer();
    const c = t.make.cook({ date: addDays(TODAY, -1) });
    await t.make.photo({ cookId: c.id }, { withFiles: false });
    expectError(await move(c.id, addDays(TODAY, 1)), 422, 'rule');
    expect((await move(c.id, TODAY)).status).toBe(200);
  });

  it('a cook with activity can still move to another past day or today', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const c = t.make.cook({ date: addDays(TODAY, -1) });
    t.make.feedback({ cookId: c.id, personId: p.id, stars: 5, madeIt: true });
    const res = await move(c.id, addDays(TODAY, -4));
    expect(res.status).toBe(200);
    const card = CookCard.parse(res.body);
    expect(card.date).toBe(addDays(TODAY, -4));
    expect(card.stats).toMatchObject({ average: 5, ratingCount: 1, hasActivity: true });
    expect((await move(c.id, TODAY)).status).toBe(200);
  });

  it('404s for an unknown cook; refuses an invalid date', async () => {
    t = await createTestServer();
    expectError(
      await move('nope', TODAY),
      404,
      'not_found',
      'That dish on that day no longer exists.',
    );
    const c = t.make.cook();
    expectError(await move(c.id, 'tomorrow'), 400, 'invalid', 'Expected YYYY-MM-DD');
    expectError(await t.api('PATCH', `/cooks/${c.id}`, {}), 400, 'invalid');
  });
});

describe('DELETE /cooks/:id (remove)', () => {
  it('deletes the cook, its feedback, its photo rows and files; 404 after', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const q = t.make.person();
    const c = t.make.cook({ date: addDays(TODAY, -1) });
    t.make.feedback({ cookId: c.id, personId: p.id, stars: 4 });
    t.make.feedback({ cookId: c.id, personId: q.id, comment: 'Nice' });
    const ph1 = await t.make.photo({ cookId: c.id });
    const ph2 = await t.make.photo({ cookId: c.id });
    // Another cook of the same dish keeps everything.
    const other = t.make.cook({ dishId: c.dishId, date: addDays(TODAY, -5) });
    t.make.feedback({ cookId: other.id, personId: p.id, stars: 2 });
    const kept = await t.make.photo({ cookId: other.id });
    expect(await t.photoFilesExist(ph1.id)).toBe(true);

    const res = await t.api('DELETE', `/cooks/${c.id}`);
    expect(res.status).toBe(204);
    expect(res.body).toBeUndefined();

    const sql = t.db.$client;
    const count = (table: string, col: string, id: string) =>
      (sql.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${col} = ?`).get(id) as { n: number })
        .n;
    expect(count('cook', 'id', c.id)).toBe(0);
    expect(count('feedback', 'cook_id', c.id)).toBe(0);
    expect(count('photo', 'cook_id', c.id)).toBe(0);
    expect(await t.photoFilesExist(ph1.id)).toBe(false);
    expect(await t.photoFilesExist(ph2.id)).toBe(false);

    expect(count('feedback', 'cook_id', other.id)).toBe(1);
    expect(await t.photoFilesExist(kept.id)).toBe(true);
    expect(CookSummary.parse((await t.api('GET', `/cooks/${other.id}`)).body).photos).toHaveLength(
      1,
    );

    expectError(await t.api('GET', `/cooks/${c.id}`), 404, 'not_found');
    expectError(
      await t.api('DELETE', `/cooks/${c.id}`),
      404,
      'not_found',
      'That dish on that day no longer exists.',
    );
  });

  it('removes a planned cook with no activity, and the dish can be added there again', async () => {
    t = await createTestServer();
    const c = t.make.cook({ date: addDays(TODAY, 2) });
    expect((await t.api('DELETE', `/cooks/${c.id}`)).status).toBe(204);
    const again = await t.api('POST', '/cooks', { dishId: c.dishId, date: c.date });
    expect(again.status).toBe(200);
  });
});

describe('the day boundary (household time zone)', () => {
  it('a cook dated today becomes past after local midnight', async () => {
    t = await createTestServer({ timezone: 'America/Los_Angeles' });
    const p = t.make.person();
    const c = t.make.cook({ date: TODAY });
    t.make.feedback({ cookId: c.id, personId: p.id, stars: 4 });
    const tomorrow = addDays(TODAY, 1);

    t.clock.now = new Date('2026-11-11T07:59:00Z'); // 11:59pm Nov 10 in LA
    let plan = await planOf(TODAY, tomorrow);
    expect(plan.today).toBe(TODAY);
    expect(dayState(plan.days[0]!.date, plan.today)).toBe('today');
    // Nov 11 is still the future, so a rated cook cannot go there.
    expectError(await t.api('PATCH', `/cooks/${c.id}`, { date: tomorrow }), 422, 'rule');

    t.clock.now = new Date('2026-11-11T08:00:30Z'); // just after midnight
    plan = await planOf(TODAY, tomorrow);
    expect(plan.today).toBe(tomorrow);
    expect(dayState(plan.days[0]!.date, plan.today)).toBe('past');
    // Now Nov 11 is today: the move is allowed.
    const res = await t.api('PATCH', `/cooks/${c.id}`, { date: tomorrow });
    expect(res.status).toBe(200);
    expect(CookCard.parse(res.body).date).toBe(tomorrow);
  });
});

describe('day notes (PUT/DELETE /days/:date/note)', () => {
  const putNote = (date: string, text: unknown) => t.api('PUT', `/days/${date}/note`, { text });

  it('sets, replaces and removes a note, shown on its day in the plan', async () => {
    t = await createTestServer();
    const soup = t.make.dish({ name: 'Soup' });
    t.make.cook({ dishId: soup.id, date: TODAY });
    const friday = addDays(TODAY, 3);

    let res = await putNote(friday, '  Eating out  ');
    expect(res.status).toBe(200);
    expect(DayNote.parse(res.body)).toEqual({ date: friday, text: 'Eating out' });
    res = await putNote(friday, 'Out: Thai place');
    expect(DayNote.parse(res.body)).toEqual({ date: friday, text: 'Out: Thai place' });
    await putNote(TODAY, 'Leftovers'); // alongside a dish

    let plan = await planOf(TODAY, friday);
    expect(plan.days.map((d) => d.note)).toEqual(['Leftovers', null, null, 'Out: Thai place']);
    expect(plan.days[0]!.cooks.map((c) => c.dish.name)).toEqual(['Soup']);

    expect((await t.api('DELETE', `/days/${friday}/note`)).status).toBe(204);
    // Removing again, or a day with no note, is fine.
    expect((await t.api('DELETE', `/days/${friday}/note`)).status).toBe(204);
    plan = await planOf(TODAY, friday);
    expect(plan.days[3]!.note).toBeNull();
  });

  it('empty or blank text removes the note', async () => {
    t = await createTestServer();
    await putNote(TODAY, 'Leftovers');
    const res = await putNote(TODAY, '   ');
    expect(res).toEqual({ status: 200, body: null });
    expect((await planOf(TODAY, TODAY)).days[0]!.note).toBeNull();
  });

  it('works on past days too, and is never a dish, a cook or a rating', async () => {
    t = await createTestServer();
    const past = addDays(TODAY, -2);
    await putNote(past, 'Leftovers');
    expect((await planOf(past, past)).days[0]).toMatchObject({ cooks: [], note: 'Leftovers' });
    expect((await t.api('GET', '/dishes')).body).toEqual([]);
    expect((await t.api('GET', `/days/${past}`)).body).toMatchObject({ cooks: [] });
  });

  it('moves a note to another day, refused onto a day that has one', async () => {
    t = await createTestServer();
    const a = addDays(TODAY, 1);
    const b = addDays(TODAY, 2);
    const c = addDays(TODAY, -5);
    await putNote(a, 'Out: Thai place');
    await putNote(b, 'Grandma visiting');

    expectError(
      await t.api('PATCH', `/days/${a}/note`, { date: b }),
      409,
      'conflict',
      'That day already has a note.',
    );
    const res = await t.api('PATCH', `/days/${a}/note`, { date: c }); // the past is fine
    expect(res.status).toBe(200);
    expect(DayNote.parse(res.body)).toEqual({ date: c, text: 'Out: Thai place' });
    const plan = await planOf(c, b);
    expect(plan.days.filter((d) => d.note).map((d) => [d.date, d.note])).toEqual([
      [c, 'Out: Thai place'],
      [b, 'Grandma visiting'],
    ]);
    // Onto its own day: nothing to do. From a day without one: not found.
    expect((await t.api('PATCH', `/days/${c}/note`, { date: c })).status).toBe(200);
    expectError(await t.api('PATCH', `/days/${a}/note`, { date: TODAY }), 404, 'not_found');
    expectError(await t.api('PATCH', `/days/${c}/note`, { date: 'soon' }), 400, 'invalid');
  });

  it('refuses a bad date, too-long text and a missing body', async () => {
    t = await createTestServer();
    expectError(await putNote('2026-02-30', 'Out'), 400, 'invalid');
    expectError(await t.api('DELETE', '/days/nope/note'), 400, 'invalid');
    expectError(
      await putNote(TODAY, 'x'.repeat(81)),
      400,
      'invalid',
      'Keep the note to 80 characters or fewer.',
    );
    expect((await putNote(TODAY, 'x'.repeat(80))).status).toBe(200);
    expectError(await putNote(TODAY, 42), 400, 'invalid');
  });
});

describe('order within a day (design 6.1)', () => {
  const names = async (date: string) =>
    (await planOf(date, date)).days[0]!.cooks.map((c) => c.dish.name);
  const add = async (name: string, date: string) => {
    const d = t.make.dish({ name });
    const res = await t.api('POST', '/cooks', { dishId: d.id, date });
    expect(res.status).toBe(200);
    return CookCard.parse(res.body);
  };
  const place = (id: string, date: string, index?: number) =>
    t.api('PATCH', `/cooks/${id}`, index === undefined ? { date } : { date, index });

  it('adds each dish last, so the first added is at the top', async () => {
    t = await createTestServer();
    await add('Soup', TODAY);
    await add('Cake', TODAY);
    await add('Bread', TODAY);
    expect(await names(TODAY)).toEqual(['Soup', 'Cake', 'Bread']);
  });

  it('reorders within the day with the same date and an index', async () => {
    t = await createTestServer();
    await add('Soup', TODAY);
    await add('Cake', TODAY);
    const bread = await add('Bread', TODAY);
    expect((await place(bread.id, TODAY, 0)).status).toBe(200);
    expect(await names(TODAY)).toEqual(['Bread', 'Soup', 'Cake']);
    expect((await place(bread.id, TODAY, 1)).status).toBe(200);
    expect(await names(TODAY)).toEqual(['Soup', 'Bread', 'Cake']);
    // Past the end: last.
    expect((await place(bread.id, TODAY, 9)).status).toBe(200);
    expect(await names(TODAY)).toEqual(['Soup', 'Cake', 'Bread']);
  });

  it('reordering is never refused, even with feedback on a past day', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const past = addDays(TODAY, -2);
    await add('Soup', past);
    const cake = await add('Cake', past);
    t.make.feedback({ cookId: cake.id, personId: p.id, stars: 4 });
    expect((await place(cake.id, past, 0)).status).toBe(200);
    expect(await names(past)).toEqual(['Cake', 'Soup']);
  });

  it('a move with an index lands there; without one it goes last', async () => {
    t = await createTestServer();
    const next = addDays(TODAY, 1);
    const soup = await add('Soup', TODAY);
    const cake = await add('Cake', TODAY);
    await add('Bread', next);
    await add('Pie', next);
    expect((await place(soup.id, next, 1)).status).toBe(200);
    expect(await names(next)).toEqual(['Bread', 'Soup', 'Pie']);
    expect((await place(cake.id, next)).status).toBe(200);
    expect(await names(next)).toEqual(['Bread', 'Soup', 'Pie', 'Cake']);
    expect(await names(TODAY)).toEqual([]);
  });

  it('a refused move leaves both days as they were', async () => {
    t = await createTestServer();
    const p = t.make.person();
    const soup = await add('Soup', TODAY);
    await add('Cake', TODAY);
    t.make.feedback({ cookId: soup.id, personId: p.id, stars: 5 });
    await add('Bread', addDays(TODAY, 1));
    expectError(await place(soup.id, addDays(TODAY, 1), 0), 422, 'rule');
    expect(await names(TODAY)).toEqual(['Soup', 'Cake']);
    expect(await names(addDays(TODAY, 1))).toEqual(['Bread']);
  });

  it('rejects a negative or fractional index', async () => {
    t = await createTestServer();
    const soup = await add('Soup', TODAY);
    expectError(await place(soup.id, TODAY, -1), 400, 'invalid');
    expectError(await place(soup.id, TODAY, 0.5), 400, 'invalid');
  });

  it('the rating sheet lists the day’s dishes in the same order', async () => {
    t = await createTestServer();
    await add('Soup', TODAY);
    const cake = await add('Cake', TODAY);
    await place(cake.id, TODAY, 0);
    const res = await t.api('GET', `/days/${TODAY}`);
    const body = res.body as { cooks: { dish: { name: string } }[] };
    expect(body.cooks.map((c) => c.dish.name)).toEqual(['Cake', 'Soup']);
  });
});
