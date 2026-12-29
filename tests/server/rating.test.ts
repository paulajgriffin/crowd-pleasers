/**
 * A3 Rating: GET /days/:date, PUT /cooks/:id/feedback/:personId,
 * POST /cooks/:id/photos, DELETE /photos/:id (design 6.2, 7).
 */
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { addDays } from '../../src/shared/dates';
import { normalizeDishName } from '../../src/shared/rules';
import { DaySheet, ErrorBody, FeedbackRow, Photo, StillToRateView } from '../../src/shared/types';
import { serverPhotoUrls } from '../../src/shared/views';
import { viewsFor } from '../../src/server/db/rows';
import { cook, dish, feedback, household, person, photo } from '../../src/server/db/schema';
import { createTestServer, testJpeg, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

const StoredFeedback = FeedbackRow.pick({ stars: true, comment: true, madeIt: true }).extend({
  personId: FeedbackRow.shape.personId,
});

function errorOf(res: { body: unknown }) {
  return ErrorBody.parse(res.body).error;
}

async function sheet(date: string) {
  const res = await t.api('GET', `/days/${date}`);
  expect(res.status).toBe(200);
  return DaySheet.parse(res.body);
}

function feedbackRows() {
  return t.db.select().from(feedback).all();
}

/** A second household with a person, a dish, a cook today and a cook photo row. */
function otherHousehold() {
  const hid = 'other-household';
  t.db.insert(household).values({ id: hid, name: 'Neighbours', timezone: 'UTC' }).run();
  const at = '2026-01-01T00:00:00.000Z';
  t.db
    .insert(person)
    .values({ id: 'other-p', householdId: hid, name: 'Neighbour', createdAt: at })
    .run();
  t.db
    .insert(dish)
    .values({
      id: 'other-d',
      householdId: hid,
      name: 'Their stew',
      nameKey: normalizeDishName('Their stew'),
      createdAt: at,
      updatedAt: at,
    })
    .run();
  t.db
    .insert(cook)
    .values({ id: 'other-c', householdId: hid, dishId: 'other-d', date: t.today, createdAt: at })
    .run();
  t.db
    .insert(photo)
    .values({ id: 'other-ph', householdId: hid, cookId: 'other-c', createdAt: at })
    .run();
}

// ---------------------------------------------------------------------------

describe('GET /days/:date', () => {
  it('lists every person in household order and the day’s cooks in the day’s order', async () => {
    t = await createTestServer();
    const theo = t.make.person({ name: 'Theo', createdAt: '2026-01-02T00:00:00.000Z' });
    const penny = t.make.person({ name: 'Penny', createdAt: '2026-01-01T00:00:00.000Z' });
    const hana = t.make.person({ name: 'Hana', createdAt: '2026-01-03T00:00:00.000Z' });
    const soup = t.make.dish({ name: 'Soup' });
    const galette = t.make.dish({ name: 'Galette' });
    const second = t.make.cook({ dishId: galette.id, position: 1 });
    const first = t.make.cook({ dishId: soup.id, position: 0 });
    t.make.cook({ date: addDays(t.today, 1) }); // another day: not listed
    t.make.feedback({ cookId: first.id, personId: hana.id, stars: 2 });
    t.make.feedback({ cookId: first.id, personId: penny.id, stars: 5, comment: 'Lovely' });
    const p = await t.make.photo({ cookId: second.id }, { withFiles: false });

    const body = await sheet(t.today);
    expect(body.date).toBe(t.today);
    expect(body.today).toBe(t.today);
    expect(body.people.map((x) => x.name)).toEqual(['Penny', 'Theo', 'Hana']);
    expect(body.cooks.map((c) => c.dish.name)).toEqual(['Soup', 'Galette']);
    // Only existing feedback rows, in household order; Theo has none.
    expect(body.cooks[0]!.feedback).toEqual([
      { personId: penny.id, stars: 5, comment: 'Lovely', madeIt: false },
      { personId: hana.id, stars: 2, comment: '', madeIt: false },
    ]);
    expect(body.cooks[0]!.feedback.some((f) => f.personId === theo.id)).toBe(false);
    expect(body.cooks[1]!.feedback).toEqual([]);
    expect(body.cooks[1]!.photos).toEqual([serverPhotoUrls(p)]);
    expect(body).toEqual(viewsFor(t.db, t.household).daySheet(t.today, t.today));
  });

  it('a day with no cooks is an empty sheet, not a 404', async () => {
    t = await createTestServer();
    t.make.person({ name: 'Penny' });
    const body = await sheet('2026-12-25');
    expect(body.cooks).toEqual([]);
    expect(body.people).toHaveLength(1);
    expect(body.today).toBe(t.today);
  });

  it('refuses a date that is not a real calendar date', async () => {
    t = await createTestServer();
    for (const bad of ['tomorrow', '2026-13-01', '2026-02-30', '2026-1-1']) {
      const res = await t.api('GET', `/days/${bad}`);
      expect(res.status).toBe(400);
      expect(errorOf(res)).toEqual({
        code: 'invalid',
        message: 'Expected a date like 2026-11-10.',
      });
    }
  });
});

// ---------------------------------------------------------------------------

describe('GET /still-to-rate (design section 5, Still to rate)', () => {
  async function toRate(personId: string) {
    const res = await t.api('GET', `/still-to-rate?person=${encodeURIComponent(personId)}`);
    expect(res.status).toBe(200);
    return StillToRateView.parse(res.body);
  }

  it('lists the last seven days’ dinners the person has given no stars to, newest first', async () => {
    t = await createTestServer();
    const penny = t.make.person({ name: 'Penny' });
    const theo = t.make.person({ name: 'Theo' });
    const soup = t.make.dish({ name: 'Soup' });
    const salad = t.make.dish({ name: 'Salad' });
    const pie = t.make.dish({ name: 'Pie' });
    const day = (n: number) => addDays(t.today, n);
    // Yesterday: two dishes, Theo rated one. Three days back: Penny rated. A week back: nobody.
    const y1 = t.make.cook({ dishId: soup.id, date: day(-1) });
    t.make.cook({ dishId: salad.id, date: day(-1) });
    const d3 = t.make.cook({ dishId: pie.id, date: day(-3) });
    t.make.cook({ dishId: soup.id, date: day(-7) });
    t.make.cook({ dishId: pie.id, date: day(-8) }); // too far back
    t.make.cook({ dishId: pie.id, date: day(0) }); // today has its Rate button
    t.make.cook({ dishId: salad.id, date: day(2) }); // not yet eaten
    t.make.feedback({ cookId: y1.id, personId: theo.id, stars: 4 });
    t.make.feedback({ cookId: d3.id, personId: penny.id, stars: 5 });
    // A comment without stars is not a rating.
    t.make.feedback({ cookId: d3.id, personId: theo.id, comment: 'Nice' });

    const forPenny = await toRate(penny.id);
    expect(forPenny.today).toBe(t.today);
    expect(forPenny.days.map((d) => [d.date, d.dishes.map((x) => x.name)])).toEqual([
      [day(-1), ['Soup', 'Salad']],
      [day(-7), ['Soup']],
    ]);
    const forTheo = await toRate(theo.id);
    expect(forTheo.days.map((d) => d.date)).toEqual([day(-3), day(-7)]);
    expect(forPenny).toEqual(viewsFor(t.db, t.household).stillToRate(penny.id, t.today));
  });

  it('a day leaves the list with the person’s first star on any of its dishes', async () => {
    t = await createTestServer();
    const penny = t.make.person({ name: 'Penny' });
    const first = t.make.cook({ date: addDays(t.today, -1) });
    const second = t.make.cook({ date: addDays(t.today, -1) });
    expect((await toRate(penny.id)).days).toHaveLength(1);
    await t.api('PUT', `/cooks/${second.id}/feedback/${penny.id}`, { stars: 3 });
    expect((await toRate(penny.id)).days).toEqual([]);
    // Clearing the stars puts it back.
    await t.api('PUT', `/cooks/${second.id}/feedback/${penny.id}`, { stars: null });
    await t.api('PUT', `/cooks/${first.id}/feedback/${penny.id}`, { madeIt: true });
    expect((await toRate(penny.id)).days).toHaveLength(1);
  });

  it('has nothing for someone who is not in the household, and needs a person', async () => {
    t = await createTestServer();
    t.make.person({ name: 'Penny' });
    t.make.cook({ date: addDays(t.today, -1) });
    otherHousehold();
    expect((await toRate('other-p')).days).toEqual([]);
    expect((await toRate('nobody')).days).toEqual([]);
    const res = await t.api('GET', '/still-to-rate');
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('invalid');
  });
});

// ---------------------------------------------------------------------------

describe('PUT /cooks/:id/feedback/:personId', () => {
  async function setup() {
    t = await createTestServer();
    const p = t.make.person({ name: 'Penny' });
    const c = t.make.cook();
    const put = (patch: unknown, cookId = c.id, personId = p.id) =>
      t.api('PUT', `/cooks/${cookId}/feedback/${personId}`, patch);
    return { p, c, put };
  }

  it('merges each field into the row and keeps the others', async () => {
    const { p, c, put } = await setup();

    let res = await put({ stars: 4 });
    expect(res.status).toBe(200);
    expect(StoredFeedback.parse(res.body)).toEqual({
      personId: p.id,
      stars: 4,
      comment: '',
      madeIt: false,
    });

    res = await put({ comment: 'Needed salt' });
    expect(res.body).toEqual({ personId: p.id, stars: 4, comment: 'Needed salt', madeIt: false });

    res = await put({ madeIt: true });
    expect(res.body).toEqual({ personId: p.id, stars: 4, comment: 'Needed salt', madeIt: true });

    res = await put({ stars: 5 });
    expect(res.body).toEqual({ personId: p.id, stars: 5, comment: 'Needed salt', madeIt: true });

    const rows = feedbackRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ cookId: c.id, personId: p.id, stars: 5, madeIt: true });
    expect(rows[0]!.updatedAt).toBe(t.clock.now.toISOString());

    // The sheet shows it.
    expect((await sheet(t.today)).cooks[0]!.feedback).toEqual([
      { personId: p.id, stars: 5, comment: 'Needed salt', madeIt: true },
    ]);
  });

  it('updates updated_at on every save', async () => {
    const { put } = await setup();
    await put({ stars: 3 });
    t.clock.now = new Date(t.clock.now.getTime() + 60_000);
    await put({ comment: 'later' });
    expect(feedbackRows()[0]!.updatedAt).toBe(t.clock.now.toISOString());
  });

  it('stars must be whole numbers from 1 to 5', async () => {
    const { put } = await setup();
    for (const stars of [0, 6, 2.5, '3', -1]) {
      const res = await put({ stars });
      expect(res.status).toBe(400);
      expect(errorOf(res).code).toBe('invalid');
    }
    for (const body of [{ comment: 5 }, { madeIt: 'yes' }]) {
      expect((await put(body)).status).toBe(400);
    }
    expect(feedbackRows()).toEqual([]);
  });

  it('refuses a body that is not JSON', async () => {
    const { p, c } = await setup();
    const res = await t.app.request(`/api/cooks/${c.id}/feedback/${p.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{nope',
    });
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(await res.json()).error).toEqual({
      code: 'invalid',
      message: 'Expected a JSON body.',
    });
  });

  it('clearing stars keeps a row that still has a comment or a tick', async () => {
    const { p, put } = await setup();
    await put({ stars: 4, comment: 'ok' });
    const res = await put({ stars: null });
    expect(res.body).toEqual({ personId: p.id, stars: null, comment: 'ok', madeIt: false });
    expect(feedbackRows()).toHaveLength(1);
  });

  it('an emptied row is deleted and answers null; it can be created again', async () => {
    const { p, put } = await setup();
    await put({ stars: 3 });
    let res = await put({ stars: null });
    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
    expect(feedbackRows()).toEqual([]);
    expect((await sheet(t.today)).cooks[0]!.feedback).toEqual([]);

    // Whitespace-only comment and an unticked box are still empty.
    res = await put({ comment: '   ', madeIt: false });
    expect(res.body).toBeNull();
    expect(feedbackRows()).toEqual([]);

    // An empty patch on no row stores nothing.
    res = await put({});
    expect(res.body).toBeNull();
    expect(feedbackRows()).toEqual([]);

    res = await put({ stars: 2 });
    expect(res.body).toEqual({ personId: p.id, stars: 2, comment: '', madeIt: false });
    expect(feedbackRows()).toHaveLength(1);
  });

  it('unticking "I made it" and clearing the comment removes the row', async () => {
    const { put } = await setup();
    await put({ madeIt: true, comment: 'mine' });
    await put({ madeIt: false });
    expect(feedbackRows()).toHaveLength(1);
    expect((await put({ comment: '' })).body).toBeNull();
    expect(feedbackRows()).toEqual([]);
  });

  it('keeps comment-only and made-it-only rows', async () => {
    t = await createTestServer();
    const a = t.make.person();
    const b = t.make.person();
    const c = t.make.cook();
    const r1 = await t.api('PUT', `/cooks/${c.id}/feedback/${a.id}`, { comment: 'Too dry' });
    expect(r1.body).toEqual({ personId: a.id, stars: null, comment: 'Too dry', madeIt: false });
    const r2 = await t.api('PUT', `/cooks/${c.id}/feedback/${b.id}`, { madeIt: true });
    expect(r2.body).toEqual({ personId: b.id, stars: null, comment: '', madeIt: true });
    expect(feedbackRows()).toHaveLength(2);
  });

  it('refuses feedback on a future cook until its day arrives', async () => {
    const { p } = await setup();
    const tomorrow = t.make.cook({ date: addDays(t.today, 1) });
    const res = await t.api('PUT', `/cooks/${tomorrow.id}/feedback/${p.id}`, { stars: 5 });
    expect(res.status).toBe(422);
    expect(errorOf(res)).toEqual({
      code: 'rule',
      message: 'You can rate a dish from its day onward.',
    });
    expect(feedbackRows()).toEqual([]);

    // Midnight passes in the household zone (Los Angeles, UTC-8).
    t.clock.now = new Date(`${addDays(t.today, 2)}T08:00:30.000Z`);
    const later = await t.api('PUT', `/cooks/${tomorrow.id}/feedback/${p.id}`, { stars: 5 });
    expect(later.status).toBe(200);
  });

  it('allows feedback on long-past cooks (no cutoff)', async () => {
    const { p } = await setup();
    const old = t.make.cook({ date: '2024-01-15' });
    const res = await t.api('PUT', `/cooks/${old.id}/feedback/${p.id}`, { stars: 1 });
    expect(res.status).toBe(200);
  });

  it('404s for an unknown cook or person, with the fake’s wording', async () => {
    const { p, c, put } = await setup();
    let res = await put({ stars: 3 }, 'no-such-cook', p.id);
    expect(res.status).toBe(404);
    expect(errorOf(res)).toEqual({
      code: 'not_found',
      message: 'That dish on that day no longer exists.',
    });
    res = await put({ stars: 3 }, c.id, 'no-such-person');
    expect(res.status).toBe(404);
    expect(errorOf(res)).toEqual({ code: 'not_found', message: 'That person no longer exists.' });
    expect(feedbackRows()).toEqual([]);
  });

  it('refuses a person or cook from another household', async () => {
    const { p, c, put } = await setup();
    otherHousehold();
    let res = await put({ stars: 3 }, c.id, 'other-p');
    expect(res.status).toBe(404);
    expect(errorOf(res).message).toBe('That person no longer exists.');
    res = await put({ stars: 3 }, 'other-c', p.id);
    expect(res.status).toBe(404);
    expect(errorOf(res).message).toBe('That dish on that day no longer exists.');
    expect(feedbackRows()).toEqual([]);
  });

  it('concurrent saves of different fields on the same row both stick', async () => {
    const { p, put } = await setup();
    await Promise.all([put({ stars: 4 }), put({ comment: 'Great crust' }), put({ madeIt: true })]);
    const rows = feedbackRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      personId: p.id,
      stars: 4,
      comment: 'Great crust',
      madeIt: true,
    });
  });

  it('feeds the cook summary and the dish stats', async () => {
    t = await createTestServer();
    const a = t.make.person({ name: 'A' });
    const b = t.make.person({ name: 'B' });
    const c = t.make.cook();
    await t.api('PUT', `/cooks/${c.id}/feedback/${a.id}`, { stars: 5, madeIt: true });
    await t.api('PUT', `/cooks/${c.id}/feedback/${b.id}`, { stars: 2, comment: 'Dry' });

    const views = viewsFor(t.db, t.household);
    const summary = views.cookSummary(c.id)!;
    expect(summary.stats).toMatchObject({
      average: 3.5,
      ratingCount: 2,
      commentCount: 1,
      hasActivity: true,
      madeBy: [{ id: a.id, name: 'A' }],
    });
    expect(summary.feedback.map((f) => [f.person.name, f.stars, f.comment])).toEqual([
      ['A', 5, ''],
      ['B', 2, 'Dry'],
    ]);
    expect(views.dishStatsOf(c.dishId, t.today)).toEqual({
      average: 3.5,
      ratingCount: 2,
      timesCooked: 1,
      lastCooked: t.today,
    });

    // Emptying every row makes the cook uncounted again.
    await t.api('PUT', `/cooks/${c.id}/feedback/${a.id}`, { stars: null, madeIt: false });
    await t.api('PUT', `/cooks/${c.id}/feedback/${b.id}`, { stars: null, comment: '' });
    const after = viewsFor(t.db, t.household);
    expect(after.cookStatsOf(c.id).hasActivity).toBe(false);
    expect(after.dishStatsOf(c.dishId, t.today).timesCooked).toBe(0);
  });
});

// ---------------------------------------------------------------------------

describe('POST /cooks/:id/photos', () => {
  it('stores both files, adds the row, and the URLs serve the photo', async () => {
    t = await createTestServer();
    const c = t.make.cook();
    const res = await t.upload('POST', `/cooks/${c.id}/photos`, await testJpeg(800, 600));
    expect(res.status).toBe(200);
    const body = Photo.parse(res.body);

    const rows = t.db.select().from(photo).all();
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row).toMatchObject({
      id: body.id,
      householdId: t.household.id,
      cookId: c.id,
      dishId: null,
      sourceUrl: null,
      createdAt: t.clock.now.toISOString(),
    });
    expect(body).toEqual(serverPhotoUrls(row));
    expect(await t.photoFilesExist(body.id)).toBe(true);

    for (const url of [body.url, body.thumbUrl]) {
      const served = await t.app.request(url);
      expect(served.status).toBe(200);
      expect(served.headers.get('content-type')).toBe('image/jpeg');
    }

    // It shows on the sheet.
    expect((await sheet(t.today)).cooks[0]!.photos).toEqual([body]);
  });

  it('a photo alone makes a cook count, and becomes the dish cover', async () => {
    t = await createTestServer();
    const c = t.make.cook({ date: addDays(t.today, -3) });
    const res = await t.upload('POST', `/cooks/${c.id}/photos`, await testJpeg());
    const body = Photo.parse(res.body);
    const views = viewsFor(t.db, t.household);
    expect(views.cookStatsOf(c.id)).toMatchObject({ hasActivity: true, photoCount: 1 });
    expect(views.cookSummary(c.id)!.photos).toEqual([body]);
    expect(views.dishStatsOf(c.dishId, t.today)).toMatchObject({
      timesCooked: 1,
      lastCooked: c.date,
      average: null,
    });
    expect(views.dishDetail(c.dishId, t.today)!.cover).toEqual(body);
  });

  it('a cook can have several photos, listed oldest first', async () => {
    t = await createTestServer();
    const c = t.make.cook();
    const first = Photo.parse(
      (await t.upload('POST', `/cooks/${c.id}/photos`, await testJpeg())).body,
    );
    t.clock.now = new Date(t.clock.now.getTime() + 1000);
    const second = Photo.parse(
      (await t.upload('POST', `/cooks/${c.id}/photos`, await testJpeg())).body,
    );
    expect((await sheet(t.today)).cooks[0]!.photos).toEqual([first, second]);
  });

  it('refuses a file that is not an image and leaves nothing behind', async () => {
    t = await createTestServer();
    const c = t.make.cook();
    const res = await t.upload(
      'POST',
      `/cooks/${c.id}/photos`,
      new TextEncoder().encode('definitely not a jpeg'),
    );
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('invalid');
    expect(t.db.select().from(photo).all()).toEqual([]);
    const { readdirSync } = await import('node:fs');
    expect(readdirSync(t.photos.dir)).toEqual([]);
  });

  it('refuses an upload without a file field', async () => {
    t = await createTestServer();
    const c = t.make.cook();
    const res = await t.app.request(`/api/cooks/${c.id}/photos`, {
      method: 'POST',
      body: new FormData(),
    });
    expect(res.status).toBe(400);
    expect(t.db.select().from(photo).all()).toEqual([]);
  });

  it('removes the files again if the row cannot be inserted', async () => {
    t = await createTestServer();
    const c = t.make.cook();
    // The cook is removed while the photo is being processed.
    const save = t.photos.save.bind(t.photos);
    let savedId = '';
    t.photos.save = async (id, bytes) => {
      await save(id, bytes);
      savedId = id;
      t.db.delete(cook).where(eq(cook.id, c.id)).run();
    };
    const res = await t.upload('POST', `/cooks/${c.id}/photos`, await testJpeg());
    expect(res.status).toBe(404);
    expect(errorOf(res).message).toBe('That dish on that day no longer exists.');
    expect(savedId).not.toBe('');
    expect(await t.photoFilesExist(savedId)).toBe(false);
    expect(t.db.select().from(photo).all()).toEqual([]);
  });

  it('refuses photos on a future cook', async () => {
    t = await createTestServer();
    const c = t.make.cook({ date: addDays(t.today, 1) });
    const res = await t.upload('POST', `/cooks/${c.id}/photos`, await testJpeg());
    expect(res.status).toBe(422);
    expect(errorOf(res)).toEqual({
      code: 'rule',
      message: 'You can rate a dish from its day onward.',
    });
    expect(t.db.select().from(photo).all()).toEqual([]);
  });

  it('404s for an unknown cook or another household’s cook', async () => {
    t = await createTestServer();
    otherHousehold();
    for (const id of ['no-such-cook', 'other-c']) {
      const res = await t.upload('POST', `/cooks/${id}/photos`, await testJpeg());
      expect(res.status).toBe(404);
      expect(errorOf(res).message).toBe('That dish on that day no longer exists.');
    }
  });
});

// ---------------------------------------------------------------------------

describe('DELETE /photos/:id', () => {
  it('removes a cook photo’s row and files; a second delete is a 404', async () => {
    t = await createTestServer();
    const c = t.make.cook();
    const body = Photo.parse(
      (await t.upload('POST', `/cooks/${c.id}/photos`, await testJpeg())).body,
    );
    const res = await t.app.request(`/api/photos/${body.id}`, { method: 'DELETE' });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(t.db.select().from(photo).all()).toEqual([]);
    expect(await t.photoFilesExist(body.id)).toBe(false);
    expect((await t.app.request(body.thumbUrl)).status).toBe(404);
    expect(viewsFor(t.db, t.household).cookStatsOf(c.id).hasActivity).toBe(false);

    const again = await t.api('DELETE', `/photos/${body.id}`);
    expect(again.status).toBe(404);
    expect(errorOf(again)).toEqual({ code: 'not_found', message: 'That photo no longer exists.' });
  });

  it('removes a dish’s own photo too', async () => {
    t = await createTestServer();
    const d = t.make.dish();
    const p = await t.make.photo({ dishId: d.id });
    expect((await t.api('DELETE', `/photos/${p.id}`)).status).toBe(204);
    expect(t.db.select().from(photo).all()).toEqual([]);
    expect(await t.photoFilesExist(p.id)).toBe(false);
  });

  it('refuses another household’s photo', async () => {
    t = await createTestServer();
    otherHousehold();
    const res = await t.api('DELETE', '/photos/other-ph');
    expect(res.status).toBe(404);
    expect(t.db.select().from(photo).all()).toHaveLength(1);
  });
});
