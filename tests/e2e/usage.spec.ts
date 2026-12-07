/**
 * The usage log (design section 5, Usage log), end to end on the real server:
 * the three journeys it is for, then the log read back through a test-only
 * route (the app itself shows none of it). Nothing on any screen changes.
 *
 * On the fixtures, Ideas has Pot roast on Most-loved, and tonight has Black
 * bean soup, the galette and the cheesecake.
 */
import { expect, test, type Page } from './fixtures';

// The fake Api records nothing: there is no log to read.
test.skip(process.env.E2E_API === 'fake', 'the usage log is the server’s');

interface LoggedEvent {
  name: string;
  source: 'server' | 'device';
  eventTime: number;
  eventUtcOffsetMin: number;
  eventDtLocal: string;
  appVersion: string;
  actionId: string | null;
  deviceId: string | null;
  personId: string | null;
  layout: string | null;
  screen: string | null;
  dishId: string | null;
  cookId: string | null;
  planDtLocal: string | null;
  subjectPersonId: string | null;
  detail: Record<string, unknown>;
}
interface Log {
  events: LoggedEvent[];
  devices: { id: string; userAgent: string }[];
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' }).locator('visible=true');

async function readLog(page: Page): Promise<Log> {
  const res = await page.request.get('/api/__test/usage');
  expect(res.ok()).toBe(true);
  return (await res.json()) as Log;
}

/** The log, once it holds an event of this name (the page sends a few at a time). */
async function logWith(page: Page, name: string): Promise<Log> {
  await expect
    .poll(async () => (await readLog(page)).events.some((e) => e.name === name), {
      message: `the log has ${name}`,
      timeout: 20_000,
    })
    .toBe(true);
  return readLog(page);
}

test('schedule from Ideas, rate it, tick a grocery line: all three are in the log', async ({
  page,
  context,
}, testInfo) => {
  const layout = testInfo.project.name === 'desktop' ? 'desktop' : 'phone';

  // Who are you? Picked on this device, and from then on named on every request.
  await page.goto('/');
  await page.getByRole('button', { name: 'Penny' }).click();
  await expect(page.getByRole('button', { name: /You are Penny/ })).toBeVisible();
  const { today } = (await (await page.request.get('/api/bootstrap')).json()) as { today: string };

  // 1. Ideas: schedule Pot roast, from Most-loved, for tonight.
  await nav(page).getByRole('link', { name: 'Ideas' }).click();
  const mostLoved = page.getByRole('region', { name: 'Most-loved' });
  await mostLoved.getByRole('button', { name: 'Schedule Pot roast' }).click();
  const dialog = page.getByRole('dialog', { name: 'Schedule Pot roast' });
  await dialog
    .getByRole('list', { name: 'The next two weeks' })
    .getByRole('button', { name: /Today/ })
    .click();
  await expect(page.getByRole('status').filter({ hasText: 'Added Pot roast to' })).toBeVisible();

  // 2. Rate it: Penny enters Theo's stars.
  await nav(page).getByRole('link', { name: 'Plan' }).click();
  await page
    .locator(`[data-date="${today}"]`)
    .getByRole('link', { name: 'Rate', exact: true })
    .click();
  const roast = page.getByRole('region', { name: 'Pot roast' });
  await roast.getByRole('button', { name: /^Theo/ }).click();
  await roast
    .getByRole('group', { name: /^Theo's rating/ })
    .getByRole('button', { name: '4 stars', exact: true })
    .click();
  await expect(
    roast
      .getByRole('group', { name: /^Theo's rating/ })
      .getByRole('button', { name: '4 stars, tap to clear' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();

  // 3. Groceries: tick a line.
  await nav(page).getByRole('link', { name: 'Groceries' }).click();
  await expect(page.getByRole('heading', { name: /to buy$/ })).toBeVisible();
  const onions = page.getByRole('checkbox', { name: /^2 onions/ });
  await onions.click();
  await expect(onions).toBeChecked();

  // Moving on sends what the page had waiting.
  await nav(page).getByRole('link', { name: 'Household' }).click();
  const log = await logWith(page, 'groceries_line_ticked');
  const one = (name: string, where: (e: LoggedEvent) => boolean = () => true) => {
    const found = log.events.filter((e) => e.name === name && where(e));
    expect(found, `one ${name}`).toHaveLength(1);
    return found[0]!;
  };

  // One browser is one device, with a cookie the page's scripts cannot read.
  expect(log.devices).toHaveLength(1);
  const cookie = (await context.cookies()).find((c) => c.name === 'cp_device');
  expect(cookie).toMatchObject({ value: log.devices[0]!.id, httpOnly: true, sameSite: 'Lax' });
  expect(await page.evaluate(() => document.cookie)).not.toContain('cp_device');

  // Every event came from that device in this layout, on the household's day.
  for (const e of log.events) {
    expect(e, e.name).toMatchObject({
      deviceId: cookie!.value,
      layout,
      eventDtLocal: today,
      appVersion: 'dev',
    });
    expect(Number.isInteger(e.eventTime)).toBe(true);
    // A screen is its route's pattern, never an address. The picker is no route.
    if (e.name === 'person_picked') expect(e.screen).toBeNull();
    else expect(e.screen, e.name).toMatch(/^\/$|^(\/([a-z][a-z-]*|:[A-Za-z]+|\*))+$/);
  }

  // The picker, then the screens in the order they were opened.
  expect(one('person_picked')).toMatchObject({
    source: 'device',
    personId: 'p-penny',
    subjectPersonId: 'p-penny',
  });
  // (Household, opened last, is still waiting on the page: it goes out within 10 seconds.)
  const opened = log.events.filter((e) => e.name === 'screen_opened').map((e) => e.screen);
  expect(opened.slice(0, 6)).toEqual(['/', '/ideas', '/', '/days/:date/rate', '/', '/groceries']);

  // Ideas: what it showed, and the card that put the dish on tonight.
  expect(one('screen_opened', (e) => e.screen === '/ideas').detail).toEqual({
    shelves: {
      'most-loved': 2,
      'try-something-new': 2,
      'bring-it-back': 2,
      'heavy-rotation': 2,
      discover: expect.any(Number),
    },
  });
  const pressed = one('dish_put_on_day');
  expect(pressed).toMatchObject({
    source: 'device',
    screen: '/ideas',
    personId: 'p-penny',
    dishId: 'd-pot-roast',
    planDtLocal: today,
    detail: { control: 'ideas_card', shelf: 'most-loved' },
  });
  // The page's report and the cook the server added share an action id.
  const added = one('cook_added');
  expect(added).toMatchObject({
    source: 'server',
    screen: '/ideas',
    personId: 'p-penny',
    dishId: 'd-pot-roast',
    planDtLocal: today,
  });
  expect(pressed.actionId).toMatch(/^[0-9a-f]{24}$/);
  expect(added.actionId).toBe(pressed.actionId);

  // The rating names whose row it is and who entered it.
  expect(one('feedback_set')).toMatchObject({
    source: 'server',
    screen: '/days/:date/rate',
    personId: 'p-penny',
    subjectPersonId: 'p-theo',
    dishId: 'd-pot-roast',
    cookId: added.cookId,
    planDtLocal: today,
    detail: { starsChanged: true, commentChanged: false, madeItChanged: false, stars: 4 },
  });
  expect(one('screen_opened', (e) => e.screen === '/days/:date/rate').planDtLocal).toBe(today);

  // Groceries: the list as it opened, and the tick, counted but not named.
  const list = one('screen_opened', (e) => e.screen === '/groceries').detail as {
    lines: number;
    ticked: number;
  };
  expect(list.lines).toBeGreaterThan(5);
  expect(list.ticked).toBe(0);
  expect(one('groceries_line_ticked')).toMatchObject({
    source: 'device',
    screen: '/groceries',
    personId: 'p-penny',
    detail: { on: true, lines: list.lines, ticked: 1 },
  });

  // Nothing typed or named is in the log, and no change was refused.
  const text = JSON.stringify(log.events);
  for (const word of ['onion', 'Pot roast', 'Penny', 'Theo']) expect(text).not.toContain(word);
  expect(log.events.filter((e) => e.name === 'change_refused')).toHaveLength(0);
});

test('a refused change is in the log, and the page says what it always said', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.goto('/ideas');
  // Pot roast on tonight, twice: the second is refused by the server.
  const { today } = (await (await page.request.get('/api/bootstrap')).json()) as { today: string };
  const first = await page.request.post('/api/cooks', {
    data: { dishId: 'd-pot-roast', date: today },
  });
  expect(first.ok()).toBe(true);
  const second = await page.request.post('/api/cooks', {
    data: { dishId: 'd-pot-roast', date: today },
  });
  expect(second.status()).toBe(409);
  expect(await second.json()).toEqual({
    error: { code: 'conflict', message: 'That dish is already on this day.' },
  });

  const log = await logWith(page, 'change_refused');
  expect(log.events.filter((e) => e.name === 'change_refused')).toMatchObject([
    { source: 'server', detail: { method: 'POST', route: '/cooks', code: 'conflict' } },
  ]);
});
