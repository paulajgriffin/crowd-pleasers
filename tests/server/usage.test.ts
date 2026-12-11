/**
 * The usage log (design section 5, Usage log): the device cookie, an event for
 * each change, refused changes, what the page reports, and the log never
 * getting in the way.
 */
import { asc } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/server/app';
import { device, usageEvent } from '../../src/server/db/schema';
import { testingRoutes } from '../../src/server/testing';
import { aboutFromAddress, appVersionFrom, DEVICE_COOKIE } from '../../src/server/usage';
import { USAGE_HEADERS } from '../../src/shared/types';
import { createTestServer, testJpeg, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => {
  vi.restoreAllMocks();
  t?.cleanup();
});

/** The headers the app's pages send. */
const page = (
  over: { person?: string; layout?: string; screen?: string; action?: string } = {},
) => {
  const h: Record<string, string> = {
    [USAGE_HEADERS.layout]: over.layout ?? 'phone',
    [USAGE_HEADERS.screen]: over.screen ?? '/',
  };
  if (over.person) h[USAGE_HEADERS.person] = over.person;
  if (over.action) h[USAGE_HEADERS.action] = over.action;
  return h;
};

const events = () => t.db.select().from(usageEvent).orderBy(asc(usageEvent.eventTime)).all();
const named = (name: string) => events().filter((e) => e.name === name);
const devices = () => t.db.select().from(device).all();

/** GET /api/bootstrap as a browser would, returning the cookie it was given. */
async function bootstrap(headers: Record<string, string> = {}) {
  const res = await t.app.request('/api/bootstrap', { headers });
  expect(res.status).toBe(200);
  const set = res.headers.get('set-cookie');
  return { set, cookie: set ? set.split(';')[0]! : null };
}

describe('the device cookie', () => {
  it("is given once, to a request with the app's headers", async () => {
    t = await createTestServer();
    const first = await bootstrap({ ...page(), 'User-Agent': 'Safari on an iPhone' });
    expect(first.set).toMatch(new RegExp(`^${DEVICE_COOKIE}=[A-Za-z0-9_-]+;`));
    expect(first.set).toMatch(/HttpOnly/i);
    expect(first.set).toMatch(/SameSite=Lax/i);
    expect(first.set).toMatch(/Max-Age=34560000/i);
    expect(first.set).toMatch(/Path=\/api/i);
    expect(devices()).toHaveLength(1);
    expect(devices()[0]).toMatchObject({
      id: first.cookie!.split('=')[1],
      userAgent: 'Safari on an iPhone',
      firstSeenAt: t.clock.now.toISOString(),
    });

    // The next visit sends it back: the same device, seen again, its cookie renewed.
    t.clock.now = new Date(t.clock.now.getTime() + 3_600_000);
    const again = await bootstrap({
      ...page(),
      Cookie: first.cookie!,
      'User-Agent': 'Safari, updated',
    });
    expect(again.cookie).toBe(first.cookie);
    expect(devices()).toHaveLength(1);
    expect(devices()[0]).toMatchObject({
      userAgent: 'Safari, updated',
      lastSeenAt: t.clock.now.toISOString(),
    });
    expect(devices()[0]!.firstSeenAt < devices()[0]!.lastSeenAt).toBe(true);
  });

  it("is never given to a request without the app's headers (the health check)", async () => {
    t = await createTestServer();
    for (let i = 0; i < 5; i++) {
      const res = await bootstrap();
      expect(res.set).toBeNull();
    }
    // Nor to one whose layout is not one of the app's two.
    expect((await bootstrap({ [USAGE_HEADERS.layout]: 'watch' })).set).toBeNull();
    expect(devices()).toHaveLength(0);
  });

  it('is Secure over https, as the tunnel says, and not over plain http', async () => {
    t = await createTestServer();
    expect((await bootstrap(page())).set).not.toMatch(/Secure/i);
    expect((await bootstrap({ ...page(), 'X-Forwarded-Proto': 'https' })).set).toMatch(/Secure/i);
  });

  it('keeps its id when its row is gone, and replaces one that is not an id', async () => {
    t = await createTestServer();
    const kept = await bootstrap({ ...page(), Cookie: `${DEVICE_COOKIE}=an-earlier-device` });
    expect(kept.cookie).toBe(`${DEVICE_COOKIE}=an-earlier-device`);
    const replaced = await bootstrap({ ...page(), Cookie: `${DEVICE_COOKIE}=not%20an%20id` });
    expect(replaced.cookie).not.toContain('not');
    expect(devices().map((d) => d.id)).toContain('an-earlier-device');
    expect(devices()).toHaveLength(2);
  });
});

describe('a change writes its event', () => {
  it('with the person, device, layout and screen it came from', async () => {
    t = await createTestServer();
    const me = t.make.person({ name: 'Penny' });
    const soup = t.make.dish({ name: 'Soup' });
    const { cookie } = await bootstrap(page({ layout: 'desktop' }));

    const res = await t.api<{ id: string }>(
      'POST',
      '/cooks',
      { dishId: soup.id, date: t.today },
      { ...page({ person: me.id, layout: 'desktop', screen: '/ideas' }), Cookie: cookie! },
    );
    expect(res.status).toBe(200);

    expect(events()).toHaveLength(1);
    expect(events()[0]).toMatchObject({
      name: 'cook_added',
      source: 'server',
      appVersion: 'dev',
      householdId: t.household.id,
      deviceId: cookie!.split('=')[1],
      personId: me.id,
      layout: 'desktop',
      screen: '/ideas',
      dishId: soup.id,
      cookId: res.body.id,
      planDtLocal: t.today,
      subjectPersonId: null,
      actionId: null,
      detail: {},
    });
  });

  it('dated in microseconds, with the household date and offset', async () => {
    // 03:30 UTC on the 8th is 19:30 on the 7th in Los Angeles.
    t = await createTestServer({ today: '2026-12-07' });
    t.clock.now = new Date('2026-12-08T03:30:00.000Z');
    await t.api('POST', '/people', { name: 'Penny' });
    expect(events()[0]).toMatchObject({
      eventTime: Date.parse('2026-12-08T03:30:00.000Z') * 1000,
      eventUtcOffsetMin: -480,
      eventDtLocal: '2026-12-07',
    });
  });

  it('is recorded with none of them for a request without the headers', async () => {
    t = await createTestServer();
    await t.api('POST', '/people', { name: 'Penny' });
    expect(events()[0]).toMatchObject({
      name: 'person_added',
      deviceId: null,
      personId: null,
      layout: null,
      screen: null,
    });
  });

  it('ignores headers that are not what the app sends', async () => {
    t = await createTestServer();
    await t.api(
      'POST',
      '/people',
      { name: 'Penny' },
      {
        [USAGE_HEADERS.person]: 'Penny Lane, who else',
        [USAGE_HEADERS.layout]: 'tablet',
        [USAGE_HEADERS.screen]: '/dishes/2026-12-07',
        [USAGE_HEADERS.action]: 'pressed the big button',
      },
    );
    expect(events()[0]).toMatchObject({
      personId: null,
      layout: null,
      screen: null,
      actionId: null,
    });
  });

  it('keeps an action id', async () => {
    t = await createTestServer();
    const soup = t.make.dish();
    await t.api(
      'POST',
      '/cooks',
      { dishId: soup.id, date: t.today },
      page({ action: 'a1b2c3d4e5f6', screen: '/ideas' }),
    );
    expect(named('cook_added')[0]).toMatchObject({ actionId: 'a1b2c3d4e5f6', screen: '/ideas' });
  });

  it('a rating keeps both people, what changed and the new stars, never the comment', async () => {
    t = await createTestServer();
    const penny = t.make.person({ name: 'Penny' });
    const theo = t.make.person({ name: 'Theo' });
    const cook = t.make.cook();
    const by = page({ person: penny.id, screen: '/days/:date/rate' });
    const put = (patch: object) => t.api('PUT', `/cooks/${cook.id}/feedback/${theo.id}`, patch, by);

    await put({ stars: 4 });
    await put({ comment: 'Came out dry' });
    await put({ madeIt: true, stars: 5 });
    await put({ stars: 5 }); // nothing changed: no event
    await put({ stars: null, comment: '', madeIt: false }); // emptied: the row goes

    const set = named('feedback_set');
    expect(set.map((e) => e.detail)).toEqual([
      { starsChanged: true, commentChanged: false, madeItChanged: false, stars: 4 },
      { starsChanged: false, commentChanged: true, madeItChanged: false, stars: 4 },
      { starsChanged: true, commentChanged: false, madeItChanged: true, stars: 5 },
      { starsChanged: true, commentChanged: true, madeItChanged: true, stars: null },
    ]);
    for (const e of set) {
      expect(e).toMatchObject({
        personId: penny.id,
        subjectPersonId: theo.id,
        cookId: cook.id,
        dishId: cook.dishId,
        planDtLocal: cook.date,
        screen: '/days/:date/rate',
      });
    }
    expect(JSON.stringify(events())).not.toContain('dry');
  });

  it('for every kind of change, carrying what the design says', async () => {
    t = await createTestServer();
    const item = t.make.feedItem();
    const tomorrow = '2026-11-11';

    // People.
    const person = (await t.api<{ id: string }>('POST', '/people', { name: 'Hana' })).body;
    await t.api('PATCH', `/people/${person.id}`, { notes: 'No cilantro' });
    // Dishes: one from a new recipe's link, one typed in.
    const fromFeed = (
      await t.api<{ id: string }>('POST', '/dishes', {
        name: 'Sticky miso chicken',
        linkUrl: `${item.url}?utm_source=feed`,
        recipe: {
          '@context': 'https://schema.org',
          '@type': 'Recipe',
          recipeIngredient: ['1 chicken'],
        },
      })
    ).body;
    const typed = (await t.api<{ id: string }>('POST', '/dishes', { name: 'Toast' })).body;
    await t.api('PATCH', `/dishes/${typed.id}`, { notes: 'Use the good butter' });
    await t.upload('PUT', `/dishes/${typed.id}/photo`, await testJpeg());
    await t.api('DELETE', `/dishes/${typed.id}/photo`);
    await t.api('DELETE', `/dishes/${typed.id}/photo`); // nothing left to remove: no event
    await t.api('POST', `/dishes/${fromFeed.id}/archive`);
    await t.api('POST', `/dishes/${fromFeed.id}/restore`);
    // Cooks.
    const cook = (
      await t.api<{ id: string }>('POST', '/cooks', { dishId: typed.id, date: t.today })
    ).body;
    await t.api('PATCH', `/cooks/${cook.id}`, { date: t.today }); // nothing asked: no event
    await t.api('PATCH', `/cooks/${cook.id}`, { date: t.today, index: 0 });
    const photo = (
      await t.upload<{ id: string }>('POST', `/cooks/${cook.id}/photos`, await testJpeg())
    ).body;
    await t.api('DELETE', `/photos/${photo.id}`);
    await t.api('PATCH', `/cooks/${cook.id}`, { date: tomorrow });
    await t.api('DELETE', `/cooks/${cook.id}`);
    await t.api('DELETE', `/dishes/${typed.id}`);
    await t.api('DELETE', `/people/${person.id}`);
    // Day notes.
    await t.api('PUT', `/days/${t.today}/note`, { text: 'Leftovers: Lasagna' });
    await t.api('PATCH', `/days/${t.today}/note`, { date: tomorrow });
    await t.api('PUT', `/days/${tomorrow}/note`, { text: 'Out: Thai place' });
    await t.api('DELETE', `/days/${tomorrow}/note`);
    await t.api('DELETE', `/days/${tomorrow}/note`); // none there: no event
    await t.api('PUT', `/days/${t.today}/note`, { text: 'Grandma visiting' });
    await t.api('PUT', `/days/${t.today}/note`, { text: '' });
    // Discover, the calendar.
    await t.api('POST', `/new-recipes/${item.id}/hide`);
    await t.api('DELETE', `/new-recipes/${item.id}/hide`);
    await t.api('POST', '/calendar');

    const about = (e: ReturnType<typeof events>[number]) =>
      Object.fromEntries(
        Object.entries({
          dish: e.dishId,
          cook: e.cookId,
          day: e.planDtLocal,
          subject: e.subjectPersonId,
        }).filter(([, v]) => v !== null),
      );
    expect(events().map((e) => [e.name, about(e), e.detail])).toEqual([
      ['person_added', { subject: person.id }, {}],
      ['person_edited', { subject: person.id }, {}],
      [
        'dish_created',
        { dish: fromFeed.id },
        // One tag, by the app's rules: Chicken (design section 5, Tags).
        { hasLink: true, hasRecipe: true, fromDiscover: true, tags: 1 },
      ],
      [
        'dish_created',
        { dish: typed.id },
        { hasLink: false, hasRecipe: false, fromDiscover: false, tags: 0 },
      ],
      ['dish_edited', { dish: typed.id }, {}],
      ['dish_photo_set', { dish: typed.id }, {}],
      ['dish_photo_removed', { dish: typed.id }, {}],
      ['dish_archived', { dish: fromFeed.id }, {}],
      ['dish_restored', { dish: fromFeed.id }, {}],
      ['cook_added', { dish: typed.id, cook: cook.id, day: t.today }, {}],
      ['cook_reordered', { dish: typed.id, cook: cook.id, day: t.today }, {}],
      ['cook_photo_added', { dish: typed.id, cook: cook.id, day: t.today }, {}],
      ['cook_photo_removed', { dish: typed.id, cook: cook.id, day: t.today }, {}],
      ['cook_moved', { dish: typed.id, cook: cook.id, day: tomorrow }, { fromDate: t.today }],
      ['cook_removed', { dish: typed.id, cook: cook.id, day: tomorrow }, {}],
      ['dish_deleted', { dish: typed.id }, {}],
      ['person_removed', { subject: person.id }, {}],
      ['day_note_set', { day: t.today }, { kind: 'leftovers' }],
      ['day_note_moved', { day: tomorrow }, { kind: 'leftovers', fromDate: t.today }],
      ['day_note_set', { day: tomorrow }, { kind: 'out' }],
      ['day_note_removed', { day: tomorrow }, { kind: 'out' }],
      ['day_note_set', { day: t.today }, { kind: 'other' }],
      ['day_note_removed', { day: t.today }, { kind: 'other' }],
      ['new_recipe_hidden', {}, { itemId: item.id }],
      ['new_recipe_shown', {}, { itemId: item.id }],
      ['calendar_link_made', {}, {}],
    ]);
    // Nothing typed is anywhere in the log.
    const log = JSON.stringify(events());
    for (const typedText of ['Lasagna', 'Thai', 'Grandma', 'cilantro', 'butter', 'Toast', 'miso']) {
      expect(log, typedText).not.toContain(typedText);
    }
  });

  it('the days a dish comes off when it is archived or deleted, and a restore by planning', async () => {
    t = await createTestServer();
    const person = t.make.person();
    const cooked = t.make.dish();
    const past = t.make.cook({ dishId: cooked.id, date: '2026-11-08' });
    t.make.feedback({ cookId: past.id, personId: person.id, stars: 5 });
    const later = t.make.cook({ dishId: cooked.id, date: '2026-11-14' });
    const never = t.make.dish();
    const planned = t.make.cook({ dishId: never.id, date: '2026-11-12' });

    await t.api('POST', `/dishes/${cooked.id}/archive`);
    // Putting an archived dish on a day restores it.
    const again = (
      await t.api<{ id: string }>('POST', '/cooks', { dishId: cooked.id, date: '2026-11-15' })
    ).body;
    await t.api('DELETE', `/dishes/${never.id}`);

    expect(events().map((e) => [e.name, e.dishId, e.cookId, e.planDtLocal])).toEqual([
      ['dish_archived', cooked.id, null, null],
      ['cook_removed', cooked.id, later.id, '2026-11-14'],
      ['cook_added', cooked.id, again.id, '2026-11-15'],
      ['dish_restored', cooked.id, null, null],
      ['cook_removed', never.id, planned.id, '2026-11-12'],
      ['dish_deleted', never.id, null, null],
    ]);
  });

  it('never gives two events the same time, though the clock stands still', async () => {
    t = await createTestServer();
    for (let i = 0; i < 20; i++) await t.api('POST', '/people', { name: `Person ${i}` });
    const times = events().map((e) => e.eventTime);
    expect(new Set(times).size).toBe(20);
    const start = t.clock.now.getTime() * 1000;
    expect(times).toEqual(Array.from({ length: 20 }, (_, i) => start + i));
  });

  it('nor after a restart with the clock set back', async () => {
    t = await createTestServer();
    await t.api('POST', '/people', { name: 'Penny' });
    const earlier = new Date(t.clock.now.getTime() - 60_000);
    const restarted = createApp({ db: t.db, photos: t.photos, clock: () => earlier });
    const res = await restarted.request('/api/people', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Theo' }),
    });
    expect(res.status).toBe(201);
    const [first, second] = events();
    expect(second!.eventTime).toBe(first!.eventTime + 1);
  });

  it("keeps the server's build", async () => {
    t = await createTestServer();
    const built = createApp({ db: t.db, photos: t.photos, appVersion: '3a9da8e' });
    await built.request('/api/calendar', { method: 'POST' });
    expect(events()[0]).toMatchObject({ name: 'calendar_link_made', appVersion: '3a9da8e' });
    expect(appVersionFrom(undefined)).toBe('dev');
    expect(appVersionFrom(' 3a9da8e\n')).toBe('3a9da8e');
    expect(appVersionFrom('not a build')).toBe('dev');
  });
});

describe('the link preview', () => {
  it('is recorded with the host and what came back', async () => {
    t = await createTestServer();
    // No network in tests: the page cannot be read, so nothing comes back.
    const res = await t.api('POST', '/link-preview', {
      url: 'https://www.example.invalid/recipes/black-bean-soup?from=newsletter',
    });
    expect(res.status).toBe(200);
    expect(named('link_preview').map((e) => e.detail)).toEqual([
      { host: 'example.invalid', result: 'nothing' },
    ]);
    expect(JSON.stringify(events())).not.toContain('black-bean');
  });
});

describe('a change the server refuses', () => {
  it('a move onto a day the dish is already on is recorded with conflict', async () => {
    t = await createTestServer();
    const me = t.make.person();
    const dish = t.make.dish();
    const tomorrow = '2026-11-11';
    const cook = t.make.cook({ dishId: dish.id });
    t.make.cook({ dishId: dish.id, date: tomorrow });

    const res = await t.api(
      'PATCH',
      `/cooks/${cook.id}`,
      { date: tomorrow },
      page({ person: me.id, layout: 'desktop' }),
    );
    expect(res.status).toBe(409);
    expect(events()).toHaveLength(1);
    expect(events()[0]).toMatchObject({
      name: 'change_refused',
      source: 'server',
      personId: me.id,
      layout: 'desktop',
      cookId: cook.id,
      detail: { method: 'PATCH', route: '/cooks/:id', code: 'conflict' },
    });
  });

  it('with each of the contract error codes, and what it was about', async () => {
    t = await createTestServer();
    const person = t.make.person();
    const future = t.make.cook({ date: '2026-11-20' });
    const cooked = t.make.cook();
    t.make.feedback({ cookId: cooked.id, personId: person.id, stars: 5 });

    expect((await t.api('DELETE', '/dishes/no-such-dish')).status).toBe(404);
    expect((await t.api('POST', '/dishes', {})).status).toBe(400);
    expect(
      (await t.api('PUT', `/cooks/${future.id}/feedback/${person.id}`, { stars: 3 })).status,
    ).toBe(422);
    expect((await t.api('DELETE', `/people/${person.id}`)).status).toBe(422);
    expect((await t.api('PUT', '/days/2026-11-12/note', { text: 'x'.repeat(81) })).status).toBe(
      400,
    );
    expect((await t.api('DELETE', '/photos/no-such-photo')).status).toBe(404);
    expect((await t.api('POST', '/nothing/here')).status).toBe(404);

    expect(
      named('change_refused').map((e) => [
        e.detail,
        e.dishId ?? e.cookId ?? e.planDtLocal,
        e.subjectPersonId,
      ]),
    ).toEqual([
      [{ method: 'DELETE', route: '/dishes/:id', code: 'not_found' }, 'no-such-dish', null],
      [{ method: 'POST', route: '/dishes', code: 'invalid' }, null, null],
      [
        { method: 'PUT', route: '/cooks/:id/feedback/:personId', code: 'rule' },
        future.id,
        person.id,
      ],
      [{ method: 'DELETE', route: '/people/:id', code: 'rule' }, null, person.id],
      [{ method: 'PUT', route: '/days/:date/note', code: 'invalid' }, '2026-11-12', null],
      [
        { method: 'DELETE', route: '/photos/:id', code: 'not_found', itemId: 'no-such-photo' },
        null,
        null,
      ],
      [{ method: 'POST', route: '/*', code: 'not_found' }, null, null],
    ]);
    expect(events()).toHaveLength(7);
  });

  it('a change refused for its size is recorded too', async () => {
    t = await createTestServer();
    const res = await t.api('POST', '/dishes', { name: 'Soup', notes: 'x'.repeat(2_100_000) });
    expect(res.status).toBe(400);
    expect(named('change_refused').map((e) => e.detail)).toEqual([
      { method: 'POST', route: '/dishes', code: 'invalid' },
    ]);
    expect(named('dish_created')).toHaveLength(0);
  });

  it('is not recorded for a read', async () => {
    t = await createTestServer();
    expect((await t.api('GET', '/dishes/no-such-dish')).status).toBe(404);
    expect((await t.api('GET', '/plan?from=nonsense&to=2026-11-10')).status).toBe(400);
    expect(events()).toHaveLength(0);
  });

  it('reads what a refused change was about from its address, and nothing typed', () => {
    expect(aboutFromAddress('/cooks/:id/feedback/:personId', '/cooks/c-1/feedback/p-2')).toEqual({
      about: { cookId: 'c-1', subjectPersonId: 'p-2' },
      itemId: null,
    });
    expect(aboutFromAddress('/days/:date/note', '/days/next%20tuesday/note').about).toEqual({
      planDate: null,
    });
    expect(aboutFromAddress('/dishes/:id', '/dishes/black%20bean%20soup').about).toEqual({
      dishId: null,
    });
    expect(aboutFromAddress('/new-recipes/:id/hide', '/new-recipes/n-9/hide').itemId).toBe('n-9');
    expect(aboutFromAddress('/dishes/:id', '/dishes/%E0%A4%A').about).toEqual({ dishId: null });
  });
});

describe('POST /api/usage', () => {
  const report = (events: unknown[], headers: Record<string, string> = page()) =>
    t.api('POST', '/usage', { appVersion: 'a1b2c3d', events }, headers);

  it('keeps the good events of a batch and drops the bad', async () => {
    t = await createTestServer();
    const me = t.make.person();
    const res = await report(
      [
        { name: 'screen_opened', agoMs: 9000, about: { dishId: 'd-soup', cookId: 'c-1' } },
        { name: 'dishes_searched', agoMs: 5000, detail: { found: 3, words: 'black bean' } },
        { name: 'dishes_searched', agoMs: 4000, detail: { found: 3 } },
        { name: 'feedback_set', agoMs: 3000, detail: {} },
        { name: 'groceries_item_added', agoMs: 2000, detail: { item: '2 lb apples' } },
        { name: 'groceries_line_ticked', agoMs: 1000, detail: { on: true, lines: 18, ticked: 3 } },
        'not an event',
        { name: 'dish_put_on_day', agoMs: 0, about: { planDate: 'soon' }, detail: {} },
        {
          name: 'dish_put_on_day',
          agoMs: 0,
          about: { dishId: 'd-soup', planDate: '2026-11-12' },
          detail: { control: 'ideas_card', shelf: 'most-loved' },
          actionId: 'a1b2c3d4e5f6',
        },
      ],
      page({ person: me.id, layout: 'desktop', screen: '/ideas' }),
    );
    expect(res.status).toBe(204);
    expect(res.body).toBeUndefined();

    const arrived = t.clock.now.getTime() * 1000;
    expect(events().map((e) => [e.name, arrived - e.eventTime, e.detail, e.actionId])).toEqual([
      ['screen_opened', 9_000_000, {}, null],
      ['dishes_searched', 4_000_000, { found: 3 }, null],
      ['groceries_line_ticked', 1_000_000, { on: true, lines: 18, ticked: 3 }, null],
      ['dish_put_on_day', 0, { control: 'ideas_card', shelf: 'most-loved' }, 'a1b2c3d4e5f6'],
    ]);
    for (const e of events()) {
      expect(e).toMatchObject({
        source: 'device',
        appVersion: 'a1b2c3d',
        personId: me.id,
        layout: 'desktop',
        screen: '/ideas',
        eventUtcOffsetMin: -480,
        eventDtLocal: t.today,
      });
    }
    expect(events()[0]).toMatchObject({ dishId: 'd-soup', cookId: 'c-1' });
    expect(events()[3]).toMatchObject({ dishId: 'd-soup', planDtLocal: '2026-11-12' });
    expect(JSON.stringify(events())).not.toMatch(/apples|black bean/);
  });

  it('keeps which part gave a suggested dish its reason, and drops a part it does not know', async () => {
    t = await createTestServer();
    const put = (detail: Record<string, unknown>, actionId: string) => ({
      name: 'dish_put_on_day',
      agoMs: 0,
      about: { dishId: 'd-kofta', planDate: '2026-11-12' },
      detail,
      actionId,
    });
    const res = await report(
      [
        put({ control: 'box_add', suggested: 'shares' }, 'a-1'),
        put({ control: 'box_drag', suggested: 'never' }, 'a-2'),
        put({ control: 'box_drag', suggested: 'rested' }, 'a-3'),
        // Not one of the three parts: the event is dropped, like any detail the contract does not know.
        put({ control: 'box_add', suggested: 'recommended' }, 'a-4'),
        put({ control: 'box_add', suggested: 2.5 }, 'a-5'),
        // A card that was not a suggested one says nothing about it.
        put({ control: 'box_add' }, 'a-6'),
      ],
      page({ layout: 'desktop', screen: '/' }),
    );
    expect(res.status).toBe(204);
    expect(named('dish_put_on_day').map((e) => [e.actionId, e.detail])).toEqual([
      ['a-1', { control: 'box_add', suggested: 'shares' }],
      ['a-2', { control: 'box_drag', suggested: 'never' }],
      ['a-3', { control: 'box_drag', suggested: 'rested' }],
      ['a-6', { control: 'box_add' }],
    ]);
  });

  it('holds an age between nothing and a day, and dates the event by it', async () => {
    t = await createTestServer({ today: '2026-12-07' });
    // 00:00:30 on the 8th in Los Angeles: a minute ago was still the 7th.
    t.clock.now = new Date('2026-12-08T08:00:30.000Z');
    await report([
      { name: 'app_shown', agoMs: 60_000 },
      { name: 'app_shown', agoMs: 0.4 },
      { name: 'app_shown', agoMs: -5000 },
      { name: 'app_shown', agoMs: 10 * 24 * 60 * 60 * 1000 },
    ]);
    const arrived = t.clock.now.getTime() * 1000;
    const byAge = events().map((e) => [arrived - e.eventTime, e.eventDtLocal]);
    expect(byAge).toEqual([
      [86_400_000_000, '2026-12-07'],
      [60_000_000, '2026-12-07'],
      [400, '2026-12-08'],
      [0, '2026-12-08'],
    ]);
  });

  it('refuses a batch that is not one, without recording a refused change', async () => {
    t = await createTestServer();
    expect((await t.api('POST', '/usage', { events: [] })).status).toBe(400);
    expect(
      (
        await t.api('POST', '/usage', {
          appVersion: 'dev',
          events: Array.from({ length: 51 }, () => ({ name: 'app_shown', agoMs: 0 })),
        })
      ).status,
    ).toBe(400);
    expect(events()).toHaveLength(0);
  });
});

describe('the log never gets in the way', () => {
  it('a log that cannot be written does not fail the change', async () => {
    t = await createTestServer();
    const complaints = vi.spyOn(console, 'error').mockImplementation(() => {});
    t.db.$client.exec('DROP TABLE usage_event');

    const person = await t.api<{ id: string }>('POST', '/people', { name: 'Penny' });
    expect(person.status).toBe(201);
    const dish = t.make.dish();
    expect((await t.api('POST', '/cooks', { dishId: dish.id, date: t.today })).status).toBe(200);
    // A refused change is still answered as it always was.
    expect((await t.api('POST', '/cooks', { dishId: dish.id, date: t.today })).status).toBe(409);
    // And a report is still answered with nothing.
    expect(
      (
        await t.api('POST', '/usage', {
          appVersion: 'dev',
          events: [{ name: 'app_shown', agoMs: 0 }],
        })
      ).status,
    ).toBe(204);
    expect(complaints).toHaveBeenCalled();
    expect(String(complaints.mock.calls[0]![0])).toContain('Usage log');
  });

  it('nor does a device that cannot be noted fail the page load', async () => {
    t = await createTestServer();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    t.db.$client.exec('DROP TABLE device');
    const res = await bootstrap(page());
    expect(res.set).toBeNull();
  });

  it('changes no response: entered-by lives only in the log', async () => {
    t = await createTestServer();
    const penny = t.make.person();
    const theo = t.make.person();
    const cook = t.make.cook();
    const res = await t.api(
      'PUT',
      `/cooks/${cook.id}/feedback/${theo.id}`,
      { stars: 4 },
      page({ person: penny.id }),
    );
    expect(res.body).toEqual({ personId: theo.id, stars: 4, comment: '', madeIt: false });
    const columns = t.db.$client.prepare('PRAGMA table_info(feedback)').all() as { name: string }[];
    expect(columns.map((c) => c.name)).toEqual([
      'cook_id',
      'person_id',
      'stars',
      'comment',
      'made_it',
      'updated_at',
    ]);
  });
});

describe('the end-to-end reset', () => {
  it('empties the log and the devices', async () => {
    t = await createTestServer();
    const app = createApp({ db: t.db, photos: t.photos, clock: () => t.clock.now, testing: true });
    expect(testingRoutes).toBeTypeOf('function');
    await app.request('/api/bootstrap', { headers: page() });
    await app.request('/api/calendar', { method: 'POST' });
    expect(events()).toHaveLength(1);
    expect(devices()).toHaveLength(1);

    const res = await app.request('/api/__test/reset', { method: 'POST' });
    expect(res.status).toBe(200);
    expect(events()).toHaveLength(0);
    expect(devices()).toHaveLength(0);
  }, 30_000);
});
