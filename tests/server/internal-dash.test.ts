/**
 * GET /api/internal/dash (design 6.13): the usage dashboards, built from the
 * household's usage log and rows.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { DashView } from '../../src/shared/dash';
import { USAGE_HEADERS } from '../../src/shared/types';
import { createTestServer, type TestServer } from '../helpers/server';

let t: TestServer;
afterEach(() => t?.cleanup());

const page = (person: string, action?: string): Record<string, string> => ({
  [USAGE_HEADERS.layout]: 'phone',
  [USAGE_HEADERS.screen]: '/',
  [USAGE_HEADERS.person]: person,
  ...(action ? { [USAGE_HEADERS.action]: action } : {}),
});

describe('GET /api/internal/dash', () => {
  it('builds the four parts from the log and the rows', async () => {
    t = await createTestServer();
    const me = t.make.person({ name: 'Penny' });
    const soup = t.make.dish({ name: 'Soup' });

    // A dish put on today from the recipe box: the page's report and the server's change.
    await t.api(
      'POST',
      '/usage',
      {
        appVersion: 'dev',
        events: [
          { name: 'dish_put_on_day', agoMs: 0, actionId: 'act1', detail: { control: 'box_add' } },
          { name: 'dishes_searched', agoMs: 0, detail: { found: 0 } },
        ],
      },
      page(me.id),
    );
    const cook = await t.api<{ id: string }>(
      'POST',
      '/cooks',
      { dishId: soup.id, date: t.today },
      page(me.id, 'act1'),
    );
    expect(cook.status).toBe(200);
    await t.api('PUT', `/cooks/${cook.body.id}/feedback/${me.id}`, { stars: 4 }, page(me.id));

    const res = await t.api<DashView>('GET', '/internal/dash?days=7');
    expect(res.status).toBe(200);
    const dash = DashView.parse(res.body);
    expect(dash.days).toBe('7');
    expect(dash.people).toEqual([{ id: me.id, name: 'Penny' }]);
    expect(dash.planning.sources[0]).toEqual({ key: 'box_add', count: 1 });
    expect(dash.planning.lead.find((l) => l.key === '0')?.count).toBe(1);
    expect(dash.friction.searches).toEqual([{ screen: '/', total: 1, empty: 1 }]);
  });

  it('starts at 30 days and refuses any other period', async () => {
    t = await createTestServer();
    expect((await t.api<DashView>('GET', '/internal/dash')).body.days).toBe('30');
    expect((await t.api('GET', '/internal/dash?days=14')).status).toBe(400);
  });

  it('records nothing in the usage log', async () => {
    t = await createTestServer();
    await t.api('GET', '/internal/dash?days=all', undefined, page('p-x'));
    expect((await t.api<DashView>('GET', '/internal/dash?days=all')).body.eventCount).toBe(0);
  });
});
