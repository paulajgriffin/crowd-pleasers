/**
 * The calendar feed: GET/POST /api/calendar and GET /calendar/<token>.ics
 * (design section 5, Calendar feed; section 9, Access).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { recipeFromText } from '../../src/shared/recipe';
import { CalendarLink } from '../../src/shared/types';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

const feed = (path: string, headers: Record<string, string> = {}) =>
  t.app.request(path, { headers: { host: 'meals.example.com', ...headers } });

async function makeLink(): Promise<string> {
  const res = await t.api('POST', '/calendar');
  expect(res.status).toBe(200);
  const { path } = CalendarLink.parse(res.body);
  expect(path).toMatch(/^\/calendar\/[A-Za-z0-9_-]{43}\.ics$/);
  return path!;
}

/** The feed's events as { uid, summary, description, start, end }, unfolded. */
function events(ics: string) {
  const lines = ics.replace(/\r\n /g, '').split('\r\n');
  const out: Record<string, string>[] = [];
  let ev: Record<string, string> | null = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') ev = {};
    else if (line === 'END:VEVENT') {
      out.push(ev!);
      ev = null;
    } else if (ev) {
      const i = line.indexOf(':');
      ev[line.slice(0, i)] = line.slice(i + 1);
    }
  }
  return out;
}

describe('the calendar link', () => {
  it('does not exist until someone makes it', async () => {
    t = await createTestServer();
    const res = await t.api('GET', '/calendar');
    expect(res.status).toBe(200);
    expect(CalendarLink.parse(res.body)).toEqual({ path: null });
  });

  it('is kept once made, and a new link replaces the old one', async () => {
    t = await createTestServer();
    const first = await makeLink();
    expect((await t.api('GET', '/calendar')).body).toEqual({ path: first });
    expect((await feed(first)).status).toBe(200);

    const second = await makeLink();
    expect(second).not.toBe(first);
    expect((await t.api('GET', '/calendar')).body).toEqual({ path: second });
    expect((await feed(first)).status).toBe(404);
    expect((await feed(second)).status).toBe(200);
  });
});

describe('the feed', () => {
  it('answers only its own address', async () => {
    t = await createTestServer();
    expect((await feed('/calendar/anything.ics')).status).toBe(404); // no link yet
    const path = await makeLink();
    const token = path.slice('/calendar/'.length, -'.ics'.length);
    expect((await feed(`/calendar/${token}`)).status).toBe(404);
    expect((await feed(`/calendar/${token.slice(1)}.ics`)).status).toBe(404);
    expect((await feed(`/calendar/${'A'.repeat(43)}.ics`)).status).toBe(404);
    expect((await feed('/calendar/')).status).toBe(404);
    expect((await feed(`/calendar/x/${token}.ics`)).status).toBe(404);
  });

  it('is iCalendar, never cached', async () => {
    t = await createTestServer();
    const res = await feed(await makeLink());
    expect(res.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    const ics = await res.text();
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(events(ics)).toEqual([]);
  });

  it('has one all-day event per day with a dish or a note, past and future', async () => {
    t = await createTestServer({ today: '2026-11-10' });
    // The lasagna has a stored recipe; the salad has only details (design section 5, Dish details).
    const lasagna = t.make.dish({
      name: 'Lasagna',
      recipe: recipeFromText('Serves 6\n\nIngredients\n- 12 lasagna sheets'),
    });
    const salad = t.make.dish({
      name: 'Green salad, with herbs',
      recipe: { '@context': 'https://schema.org', '@type': 'Recipe', recipeCategory: 'Side' },
    });
    // Long ago, today, and far ahead: all history, not only upcoming days.
    const longAgo = t.make.cook({ dishId: lasagna.id, date: '2025-03-01' });
    const tonight = t.make.cook({ dishId: lasagna.id, date: '2026-11-10' });
    t.make.cook({ dishId: salad.id, date: '2026-11-10' });
    t.make.cook({ dishId: salad.id, date: '2027-01-15' });
    expect((await t.api('PUT', '/days/2026-11-10/note', { text: 'Grandma visiting' })).status).toBe(
      200,
    );
    expect(
      (await t.api('PUT', '/days/2026-12-31/note', { text: 'Dining out: Thai place' })).status,
    ).toBe(200);

    const res = await feed(await makeLink(), { 'x-forwarded-proto': 'https' });
    const evs = events(await res.text());
    expect(evs.map((e) => [e['DTSTART;VALUE=DATE'], e['DTEND;VALUE=DATE'], e.SUMMARY])).toEqual([
      ['20250301', '20250302', 'Lasagna'],
      ['20261110', '20261111', 'Grandma visiting · Lasagna\\, Green salad\\, with herbs'],
      ['20261231', '20270101', 'Dining out: Thai place'],
      ['20270115', '20270116', 'Green salad\\, with herbs'],
    ]);
    // The dish page of the day's first dish with a recipe, at that day's cook (design 6.5).
    expect(evs.map((e) => e.LOCATION)).toEqual([
      `https://meals.example.com/dishes/${lasagna.id}?cook=${longAgo.id}`,
      `https://meals.example.com/dishes/${lasagna.id}?cook=${tonight.id}`,
      undefined, // only a note: nothing to cook
      undefined, // a salad with details and no recipe text: nothing to cook from
    ]);
    expect(evs[1]!.UID).toBe(`2026-11-10-${t.household.id}@crowd-pleasers`);
    expect(evs[1]!.TRANSP).toBe('TRANSPARENT');
    expect(evs[1]!.DESCRIPTION).toBe(
      [
        'Grandma visiting',
        `Lasagna\\nhttps://meals.example.com/dishes/${lasagna.id}`,
        `Green salad\\, with herbs\\nhttps://meals.example.com/dishes/${salad.id}`,
      ].join('\\n\\n'),
    );
  });

  it('follows the plan: a moved dish moves its event, an emptied day leaves', async () => {
    t = await createTestServer();
    const path = await makeLink();
    const c = t.make.cook({ date: '2026-11-12' });
    const before = events(await (await feed(path)).text());
    expect(before.map((e) => e['DTSTART;VALUE=DATE'])).toEqual(['20261112']);

    expect((await t.api('PATCH', `/cooks/${c.id}`, { date: '2026-11-13' })).status).toBe(200);
    const after = events(await (await feed(path)).text());
    expect(after.map((e) => e['DTSTART;VALUE=DATE'])).toEqual(['20261113']);
  });

  it('links to the address it was read at when there is no forwarded scheme', async () => {
    t = await createTestServer();
    const d = t.make.dish({ name: 'Soup' });
    t.make.cook({ dishId: d.id, date: '2026-11-10' });
    const ics = await (await feed(await makeLink())).text();
    expect(events(ics)[0]!.DESCRIPTION).toBe(`Soup\\nhttp://meals.example.com/dishes/${d.id}`);
  });
});
