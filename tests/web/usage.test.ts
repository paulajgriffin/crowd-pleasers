/**
 * The page's queue of what it reports to the usage log (design section 5,
 * Usage log): each event's age, the sizes of the batches, and a send that
 * fails being dropped.
 */
import { describe, expect, it, vi } from 'vitest';
import { ReportedEvent, USAGE_REPORT_MAX, UsageReport } from '../../src/shared/types';
import {
  createUsageQueue,
  newActionId,
  screenOf,
  track,
  USAGE_SEND_AT,
  USAGE_SEND_EVERY_MS,
} from '../../src/web/app/usage';
import { createFakeApi } from '../../src/web/api/fake';
import { createFakeStore, setFakeDelay } from '../../src/web/api/fake/store';
import {
  onBeforeUsageContextChange,
  setUsageContext,
  usageContext,
  usageHeaders,
} from '../../src/web/api/usage-context';
import { USAGE_HEADERS } from '../../src/shared/types';

type Sent = { appVersion: string; events: ReportedEvent[] };

/** A queue on a timer the test moves by hand. */
function setup(send?: (batch: Sent) => Promise<unknown>) {
  const sent: Sent[] = [];
  const clock = { now: 1000 };
  const timers: { fn: () => void; ms: number; handle: number }[] = [];
  const queue = createUsageQueue({
    send:
      send ??
      (async (batch) => {
        sent.push(batch as Sent);
      }),
    now: () => clock.now,
    appVersion: 'a1b2c3d',
    schedule: (fn, ms) => {
      const handle = timers.length + 1;
      timers.push({ fn, ms, handle });
      return handle;
    },
    cancel: (handle) => {
      const i = timers.findIndex((t) => t.handle === handle);
      if (i >= 0) timers.splice(i, 1);
    },
  });
  const tick = (name: 'groceries_line_moved' | 'app_shown' = 'groceries_line_moved') =>
    queue.add({ name, about: {}, detail: {} });
  return { queue, sent, clock, timers, tick };
}

describe('the queue of what the page reports', () => {
  it('sends each event with how long ago it happened, by the page timer', () => {
    const { queue, sent, clock } = setup();
    queue.add({ name: 'app_shown', about: {}, detail: {} });
    clock.now += 2500;
    queue.add({
      name: 'dish_put_on_day',
      about: { dishId: 'd-soup', planDate: '2026-12-09' },
      detail: { control: 'ideas_card', shelf: 'most-loved' },
      actionId: 'a1b2c3',
    });
    clock.now += 499.6;
    queue.flush();

    expect(sent).toEqual([
      {
        appVersion: 'a1b2c3d',
        events: [
          { name: 'app_shown', agoMs: 3000, about: {}, detail: {} },
          {
            name: 'dish_put_on_day',
            agoMs: 500,
            about: { dishId: 'd-soup', planDate: '2026-12-09' },
            detail: { control: 'ideas_card', shelf: 'most-loved' },
            actionId: 'a1b2c3',
          },
        ],
      },
    ]);
    // What goes out is what the contract takes.
    expect(UsageReport.safeParse(sent[0]).success).toBe(true);
    for (const event of sent[0]!.events) expect(ReportedEvent.safeParse(event).success).toBe(true);
    expect(queue.size()).toBe(0);
  });

  it('keeps the moment an event was given, for one that waited to be added', () => {
    const { queue, sent, clock } = setup();
    queue.add({ name: 'screen_opened', about: {}, detail: { lines: 18, ticked: 0 }, at: 400 });
    clock.now = 1900;
    queue.flush();
    expect(sent[0]!.events[0]).toMatchObject({ name: 'screen_opened', agoMs: 1500 });
  });

  it('waits 10 seconds from the first event, then sends them together', () => {
    const { sent, timers, tick, clock } = setup();
    tick();
    clock.now += 4000;
    tick();
    expect(sent).toHaveLength(0);
    expect(timers.map((t) => t.ms)).toEqual([USAGE_SEND_EVERY_MS]);

    timers[0]!.fn();
    expect(sent.map((b) => b.events.length)).toEqual([2]);

    // The next event starts a new wait.
    timers.length = 0;
    tick();
    expect(timers).toHaveLength(1);
  });

  it('sends at 20 events without waiting, and drops the wait', () => {
    const { queue, sent, timers, tick } = setup();
    for (let i = 0; i < USAGE_SEND_AT - 1; i++) tick();
    expect(sent).toHaveLength(0);
    expect(queue.size()).toBe(19);
    tick();
    expect(sent.map((b) => b.events.length)).toEqual([20]);
    expect(queue.size()).toBe(0);
    expect(timers).toHaveLength(0);
    expect(USAGE_SEND_AT).toBeLessThanOrEqual(USAGE_REPORT_MAX);
  });

  it('sends nothing when nothing is waiting', () => {
    const { queue, sent } = setup();
    queue.flush();
    queue.flush();
    expect(sent).toHaveLength(0);
  });

  it('drops a send that fails, and carries on', async () => {
    const send = vi
      .fn<(batch: Sent) => Promise<unknown>>()
      .mockRejectedValueOnce(new Error('Could not reach the server.'))
      .mockImplementationOnce(() => {
        throw new Error('no fetch here');
      })
      .mockResolvedValue(undefined);
    const { queue, tick } = setup(send);

    tick();
    expect(() => queue.flush()).not.toThrow();
    await Promise.resolve(); // the rejection is swallowed, not left unhandled
    expect(queue.size()).toBe(0);

    tick();
    expect(() => queue.flush()).not.toThrow();
    expect(queue.size()).toBe(0);

    tick('app_shown');
    queue.flush();
    expect(send).toHaveBeenCalledTimes(3);
    // The failed events were not sent again.
    expect(send.mock.calls[2]![0].events.map((e) => e.name)).toEqual(['app_shown']);
  });
});

describe('what the page says of itself', () => {
  it('track does nothing, and throws nothing, before reporting has started', () => {
    expect(() => track('app_shown', {}, {})).not.toThrow();
  });

  it('an action id is random and fits the contract', () => {
    const ids = new Set(Array.from({ length: 50 }, newActionId));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{24}$/);
  });

  it("a screen is its route's pattern, never the address", () => {
    const pages = [
      { index: true },
      { path: 'dishes/:id' },
      { path: 'days/:date/rate' },
      { path: '*' },
    ];
    expect(screenOf(pages, { pathname: '/' }).screen).toBe('/');
    expect(screenOf(pages, { pathname: '/dishes/3f2c1a9e' })).toEqual({
      screen: '/dishes/:id',
      params: { id: '3f2c1a9e' },
    });
    expect(screenOf(pages, { pathname: '/days/2026-12-07/rate' }).screen).toBe('/days/:date/rate');
    expect(screenOf(pages, { pathname: '/somewhere/else' }).screen).toBe('/*');
  });

  it('names the person, layout and screen on a request, and the action when given', () => {
    setUsageContext({ person: null, layout: null, screen: null });
    expect(usageHeaders()).toEqual({});
    setUsageContext({ person: 'p-penny', layout: 'phone', screen: '/ideas' });
    expect(usageHeaders('a1b2c3')).toEqual({
      [USAGE_HEADERS.person]: 'p-penny',
      [USAGE_HEADERS.layout]: 'phone',
      [USAGE_HEADERS.screen]: '/ideas',
      [USAGE_HEADERS.action]: 'a1b2c3',
    });
    setUsageContext({ person: null, layout: null, screen: null });
  });

  it('sends what is waiting before the person, layout or screen changes', () => {
    setUsageContext({ person: null, layout: 'phone', screen: '/' });
    const seen: (string | null)[] = [];
    onBeforeUsageContextChange(() => seen.push(usageContext().screen));
    setUsageContext({ screen: '/ideas' });
    setUsageContext({ screen: '/ideas' }); // no change: nothing to send
    setUsageContext({ layout: 'desktop' });
    // Each time, the old values were still in place.
    expect(seen).toEqual(['/', '/ideas']);
    onBeforeUsageContextChange(() => {
      throw new Error('the queue broke');
    });
    expect(() => setUsageContext({ screen: '/dishes' })).not.toThrow();
    expect(usageContext().screen).toBe('/dishes');
    onBeforeUsageContextChange(null);
    setUsageContext({ person: null, layout: null, screen: null });
  });
});

describe('the fake Api', () => {
  it('records nothing, and takes an action id on a new cook', async () => {
    setFakeDelay(0);
    const api = createFakeApi(createFakeStore('America/Los_Angeles'));
    await expect(
      api.usage.report({ appVersion: 'dev', events: [{ name: 'app_shown', agoMs: 0 }] }),
    ).resolves.toBeUndefined();
    const { today } = await api.bootstrap();
    const dish = await api.dishes.create({ name: 'Pho' });
    const card = await api.cooks.create({ dishId: dish.id, date: today }, 'a1b2c3');
    expect(card.dish.id).toBe(dish.id);
  });
});
