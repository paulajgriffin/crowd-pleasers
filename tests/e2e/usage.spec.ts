/**
 * The usage log (design section 5, Usage log), end to end on the real server:
 * the three journeys it is for, then the log read back through a test-only
 * route (the app itself shows none of it). Nothing on any screen changes.
 *
 * On the fixtures, Ideas has Pot roast on Most-loved, and tonight has Black
 * bean soup, the galette and the cheesecake.
 */
import { expect, test, type Page } from './fixtures';
import { addDays } from '../../src/shared/dates';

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

test('a suggested dish put on a day says which part gave its reason (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop',
    'Suggested dishes are in the desktop’s recipe box.',
  );
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.goto('/');
  const { today } = (await (await page.request.get('/api/bootstrap')).json()) as { today: string };
  const sun = addDays(today, 5);
  const last = addDays(today, 7);
  const day = (date: string) => page.locator(`[data-date="${date}"]`);
  const box = page.getByRole('complementary', { name: /^(Recipe box|Adding to) / });
  const suggested = box.getByRole('list', { name: 'Suggested' }).getByRole('listitem');
  await expect(suggested).toHaveCount(6);

  // Add on a suggested row, with a day picked: Lamb kofta is there for a shared food.
  await day(sun)
    .getByRole('button', { name: /^Add a dish to / })
    .click();
  await suggested.getByRole('button', { name: 'Add Lamb kofta', exact: true }).click();
  await expect(box.getByRole('button', { name: 'Added Lamb kofta', exact: true })).toBeVisible();
  // A card that is not a suggested one says nothing of it.
  await box.getByRole('button', { name: 'Add Shakshuka', exact: true }).click();
  await expect(box.getByRole('button', { name: 'Added Shakshuka', exact: true })).toBeVisible();
  await box.getByRole('button', { name: 'Done' }).click();
  // A suggested row dragged onto a day: Pot roast is liked and rested.
  await suggested.filter({ hasText: 'Pot roast' }).dragTo(day(last));
  await expect(day(last).getByRole('link', { name: 'Pot roast' })).toBeVisible();
  // And one added lately and never had.
  await suggested.filter({ hasText: 'Lemon pasta' }).dragTo(day(last));
  await expect(day(last).getByRole('link', { name: 'Lemon pasta' })).toBeVisible();

  // Moving on sends what the page had waiting.
  await nav(page).getByRole('link', { name: 'Household' }).click();
  const puts = (log: Log) => log.events.filter((e) => e.name === 'dish_put_on_day');
  await expect.poll(async () => puts(await readLog(page)).length, { timeout: 20_000 }).toBe(4);
  const log = await readLog(page);
  expect(puts(log).map((e) => [e.dishId, e.planDtLocal, e.detail])).toEqual([
    ['d-kofta', sun, { control: 'box_add', suggested: 'shares' }],
    ['d-shakshuka', sun, { control: 'box_add' }],
    ['d-pot-roast', last, { control: 'box_drag', suggested: 'rested' }],
    ['d-lemon-pasta', last, { control: 'box_drag', suggested: 'never' }],
  ]);
  // Each shares its action id with the cook the server added.
  for (const put of puts(log)) {
    expect(put).toMatchObject({ source: 'device', screen: '/', layout: 'desktop' });
    const added = log.events.filter((e) => e.name === 'cook_added' && e.actionId === put.actionId);
    expect(added).toMatchObject([{ dishId: put.dishId, planDtLocal: put.planDtLocal }]);
  }
  // The log has the part, never the reason's words or the score.
  expect(JSON.stringify(log.events)).not.toMatch(/onion|weeks ago|score/);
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

test('the other controls each leave their event, with what the design lists and no words', async ({
  page,
  context,
}, testInfo) => {
  const desktop = testInfo.project.name === 'desktop';
  const SOUP = 'Black bean soup with toasted cumin seed crema';
  const link = 'https://smittenkitchen.com/2010/04/new-york-cheesecake/';
  // A dish page asks the browser to keep the screen on: stand in for that.
  await page.addInitScript(() => {
    localStorage.setItem('crowd-pleasers.person', 'p-penny');
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => ({ release: async () => {}, addEventListener: () => {} }),
      },
    });
  });
  /** Click something that opens another tab, and close the tab. */
  const inNewTab = async (click: () => Promise<void>) => {
    const popup = context.waitForEvent('page');
    await click();
    await (await popup).close();
  };

  // The dish form, opened from the share sheet: a link in its address.
  await page.goto(`/dishes/new?link=${encodeURIComponent(link)}`);
  await expect(page.getByRole('heading', { name: 'New dish', level: 1 })).toBeVisible();
  const { today } = (await (await page.request.get('/api/bootstrap')).json()) as { today: string };

  // Dishes: a search, ended by clearing the field.
  await nav(page).getByRole('link', { name: 'Dishes' }).click();
  const search = page.getByRole('searchbox', { name: 'Search dishes' });
  await search.fill('GRILL');
  await expect(page.getByRole('main').getByRole('article')).toHaveCount(1);
  await search.fill('');
  // And one that finds dishes by an ingredient (design section 5, Search by ingredient).
  await expect(page.getByRole('main').getByRole('article')).not.toHaveCount(1);
  await search.fill('cheddar');
  await expect(page.getByRole('main').getByRole('article')).toHaveCount(2);
  await search.fill('');

  // The dish page: Keep screen on, the multiple, the recipe's link.
  await page.getByRole('main').getByRole('link', { name: SOUP }).first().click();
  await expect(page.getByRole('heading', { name: SOUP, level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Keep screen on' }).click();
  await page
    .getByRole('group', { name: `${SOUP} amount` })
    .getByRole('button', { name: 'More' })
    .click();
  await inNewTab(() =>
    page
      .getByRole('link', { name: /smittenkitchen\.com/ })
      .first()
      .click(),
  );

  // The Plan: a search for a day, and its first result put on that day.
  await nav(page).getByRole('link', { name: 'Plan' }).click();
  const tonight = page.locator(`[data-date="${today}"]`);
  await tonight.getByRole('button', { name: /^Add a dish to / }).click();
  if (desktop) {
    const box = page.getByRole('complementary', { name: /^Adding to / });
    await box.getByRole('searchbox').fill('lemon');
    await expect(box.getByRole('listitem').filter({ hasText: 'Lemon pasta' })).toBeVisible();
    await box.getByRole('searchbox').press('Enter');
    await expect(tonight.getByRole('article').filter({ hasText: 'Lemon pasta' })).toBeVisible();
    // A recipe box card: Add with the day picked, then another dragged onto a day.
    await box.getByRole('button', { name: 'Add Miso salmon', exact: true }).click();
    await expect(tonight.getByRole('article').filter({ hasText: 'Miso salmon' })).toBeVisible();
    await box.getByRole('button', { name: 'Done' }).click();
    const lentils = page
      .getByRole('complementary', { name: /^Recipe box / })
      .getByRole('listitem')
      .filter({ hasText: 'Red lentil dal' });
    await lentils.dragTo(tonight);
    await expect(tonight.getByRole('article').filter({ hasText: 'Red lentil dal' })).toBeVisible();
    // Cook: the browser lets through what it lets through.
    const tabs: Page[] = [];
    context.on('page', (tab) => tabs.push(tab));
    await tonight.getByRole('button', { name: 'Cook', exact: true }).click();
    await expect.poll(() => tabs.length).toBeGreaterThan(0);
    for (const tab of tabs) await tab.close();
  } else {
    const dialog = page.getByRole('dialog', { name: /^Add a dish to / });
    await dialog.getByRole('combobox').fill('lemon');
    await expect(page.getByRole('option', { name: /Lemon pasta/ })).toBeVisible();
    await dialog.getByRole('combobox').press('Enter');
    await expect(tonight.getByRole('article').filter({ hasText: 'Lemon pasta' })).toBeVisible();
    // "Add … as a new dish".
    await dialog.getByRole('combobox').fill('Zarzuela');
    await page.getByRole('option', { name: 'Add "Zarzuela" as a new dish' }).click();
    await expect(tonight.getByRole('article').filter({ hasText: 'Zarzuela' })).toBeVisible();
    await page.keyboard.press('Escape');
  }

  // Groceries: days, a multiplier, an item added by hand, a tick, ticks cleared.
  await nav(page).getByRole('link', { name: 'Groceries' }).click();
  await expect(page.getByRole('heading', { name: /to buy$/ })).toBeVisible();
  if (!desktop) await page.getByRole('button', { name: /^Shopping for/ }).click();
  await page.getByRole('group', { name: 'Days' }).getByRole('button').nth(6).click();
  await page
    .getByRole('group', { name: `${SOUP} amount` })
    .getByRole('button', { name: 'Less' })
    .click();
  await page.getByRole('textbox', { name: /Add an item/ }).fill('2 lb apples');
  await page.getByRole('textbox', { name: /Add an item/ }).press('Enter');
  await page.getByRole('checkbox', { name: /apples/ }).click();
  await page.getByRole('button', { name: 'Clear ticks' }).click();

  // Household: the two toggles.
  await nav(page).getByRole('link', { name: 'Household' }).click();
  await page.getByRole('button', { name: 'Show holidays' }).click();
  await page.getByRole('button', { name: 'Show food days' }).click();
  await nav(page).getByRole('link', { name: 'Plan' }).click();

  const log = await logWith(page, 'setting_switched');
  const device = log.events.filter((e) => e.source === 'device');
  const named = (name: string) => device.filter((e) => e.name === name);
  const details = (name: string) => named(name).map((e) => e.detail);

  // The dish form knew it was opened with a link in its address.
  expect(named('screen_opened')[0]).toMatchObject({
    screen: '/dishes/new',
    detail: { withLink: true },
  });
  // How many were found, and how many of those by an ingredient. Never the words.
  expect(details('dishes_searched').slice(0, 2)).toEqual([
    { found: 1, byIngredient: 0 },
    { found: 2, byIngredient: 2 },
  ]);
  expect(named('dishes_searched').filter((e) => e.screen === '/dishes')).toHaveLength(2);
  expect(named('screen_opened').find((e) => e.screen === '/dishes/:id')).toMatchObject({
    dishId: 'd-soup',
  });
  expect(named('keep_screen_on_switched')).toMatchObject([
    { dishId: 'd-soup', detail: { on: true } },
  ]);
  // The soup is at ×2 on the fixtures' list; here it has no cook, so it starts at ×1.
  expect(named('dish_multiple_changed')).toMatchObject([
    { dishId: 'd-soup', cookId: null, detail: { multiple: 1.5 } },
  ]);
  expect(named('recipe_link_opened')).toMatchObject([{ dishId: 'd-soup', screen: '/dishes/:id' }]);

  // "lemon" finds one dish; on a phone, "Zarzuela" then finds none and is added as new.
  expect(named('dishes_searched').filter((e) => e.screen === '/')).toMatchObject(
    [1, ...(desktop ? [] : [0])].map((found) => ({ planDtLocal: today, detail: { found } })),
  );
  const puts = named('dish_put_on_day');
  expect(puts.map((e) => (e.detail as { control: string }).control)).toEqual(
    desktop ? ['search_result', 'box_add', 'box_drag'] : ['search_result', 'new_dish'],
  );
  // Each press is joined to the cook it added, and to no other.
  const added = log.events.filter((e) => e.name === 'cook_added');
  expect(added.map((e) => e.actionId)).toEqual(puts.map((e) => e.actionId));
  expect(added.map((e) => e.dishId)).toEqual(puts.map((e) => e.dishId));
  expect(new Set(puts.map((e) => e.actionId)).size).toBe(puts.length);
  for (const e of puts) expect(e).toMatchObject({ screen: '/', planDtLocal: today });
  if (desktop) {
    expect(named('cook_pressed')).toHaveLength(1);
    const cooked = named('cook_pressed')[0]!.detail as { recipes: number; opened: number };
    expect(named('cook_pressed')[0]!.planDtLocal).toBe(today);
    expect(cooked.recipes).toBeGreaterThanOrEqual(2);
    expect(cooked.opened).toBeGreaterThanOrEqual(1);
  } else {
    expect(named('cook_pressed')).toHaveLength(0);
  }

  expect(named('groceries_days_changed')).toHaveLength(1);
  expect(named('groceries_multiplier_changed')).toMatchObject([
    { dishId: 'd-soup', detail: { multiplier: expect.any(Number) } },
  ]);
  expect(named('groceries_multiplier_changed')[0]!.cookId).not.toBeNull();
  expect(details('groceries_item_added')).toEqual([{}]);
  expect(named('groceries_line_ticked')).toMatchObject([{ detail: { on: true, ticked: 1 } }]);
  expect(details('groceries_ticks_cleared')).toEqual([{}]);

  expect(details('setting_switched')).toEqual([
    { setting: 'holidays', on: false },
    { setting: 'food_days', on: false },
  ]);

  // Never the words: what was searched for, typed or added by hand. ("lemon" is
  // left out: the fixtures' ids are words, and Lemon pasta's is `d-lemon-pasta`.)
  const text = JSON.stringify(log.events).toLowerCase();
  for (const word of ['grill', 'cheddar', 'zarzuela', 'apples', 'smittenkitchen.com/2010']) {
    expect(text, word).not.toContain(word);
  }
});

test('Still to rate: the Plan says how many dinners it counted, and a press names its day', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.goto('/');
  await page.getByRole('link', { name: /^1 to rate/ }).click();
  await expect(page).toHaveURL(/\/days\/\d{4}-\d\d-\d\d\/rate$/);

  const log = await logWith(page, 'still_to_rate_pressed');
  const today = log.events[0]!.eventDtLocal;
  // Penny's one dinner still to rate is three days back (the fixtures).
  const pressed = log.events.find((e) => e.name === 'still_to_rate_pressed')!;
  expect(pressed).toMatchObject({
    source: 'device',
    personId: 'p-penny',
    screen: '/',
    planDtLocal: addDays(today, -3),
    detail: {},
  });
  const opened = log.events.find((e) => e.name === 'screen_opened' && e.screen === '/')!;
  expect(opened.detail).toEqual({ toRate: 1 });
});
