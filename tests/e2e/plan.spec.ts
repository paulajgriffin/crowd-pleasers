/**
 * Plan screen (design 6.1, rules in 7), at phone and desktop sizes. The fake
 * Api reseeds from the fixtures on every page load; the real server is reset
 * before each test.
 *
 * The phone is a day list whose "+" opens the add dialog. The desktop is the
 * worktop: day rows beside the recipe box, where "+" picks a day and the
 * recipe box adds to it. Tests that go through the dialog are the phone's;
 * the worktop's are marked (desktop).
 */
import { expect, test, type Locator, type Page, type TestInfo } from './fixtures';
import {
  addDays,
  formatMonthDay,
  formatRange,
  formatWeekday,
  formatWeekdayLong,
  planSpan,
} from '../../src/shared/dates';

const isDesktop = (testInfo: TestInfo) => testInfo.project.name === 'desktop';

async function openPlan(page: Page): Promise<string> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Penny' }).click();
  const todayPanel = page.locator('[data-state="today"]');
  await expect(todayPanel).toBeVisible();
  return (await todayPanel.getAttribute('data-date'))!;
}

const day = (page: Page, date: string) => page.locator(`[data-date="${date}"]`);
const card = (page: Page, date: string, name: string) =>
  day(page, date)
    .getByRole('article')
    .filter({ has: page.getByRole('link', { name }) });

const addDialog = (page: Page) => page.getByRole('dialog', { name: /^Add a dish to / });
/** The desktop's recipe box, browsing ("Recipe box") or with a day picked ("Adding to"). */
const recipeBox = (page: Page) =>
  page.getByRole('complementary', { name: /^(Recipe box|Adding to) / });
/** A dish in the recipe box: a card, or a row in a narrower window. */
const boxDish = (page: Page, name: string) =>
  recipeBox(page).getByRole('listitem').filter({ hasText: name });
/** The suggested dishes that lead the recipe box, as rows (design section 5, Suggestions). */
const suggestedRows = (page: Page) =>
  recipeBox(page).getByRole('list', { name: 'Suggested' }).getByRole('listitem');
/** The dishes after them: cards, or rows in a narrower window. */
const otherDishes = (page: Page) =>
  recipeBox(page).getByRole('list', { name: 'Other dishes' }).getByRole('listitem');
/** Shows the suggested dishes held back behind "N more suggested". */
const showAllSuggested = (page: Page) =>
  recipeBox(page)
    .getByRole('button', { name: /more suggested$/ })
    .click();
/** Where a day is added to: the phone's dialog, the desktop's recipe box. */
const adder = (page: Page, testInfo: TestInfo) =>
  isDesktop(testInfo) ? recipeBox(page) : addDialog(page);

/** Phone: "+" opens the day's add dialog, its search focused. */
async function openAdd(page: Page, date: string) {
  await day(page, date)
    .getByRole('button', { name: /^Add a dish to / })
    .click();
  const field = addDialog(page).getByRole('combobox');
  await expect(field).toBeFocused();
  return field;
}

/** Desktop: "+" picks the day for the recipe box, its search focused. */
async function pickDay(page: Page, date: string) {
  await day(page, date)
    .getByRole('button', { name: /^Add a dish to / })
    .click();
  await expect(day(page, date)).toHaveAttribute('data-picked', 'true');
  const field = recipeBox(page).getByRole('searchbox');
  await expect(field).toBeFocused();
  return field;
}

/** "+" on a day, at either size: the dialog on a phone, the picked day on desktop. */
const startAdding = (page: Page, testInfo: TestInfo, date: string) =>
  isDesktop(testInfo) ? pickDay(page, date) : openAdd(page, date);

/** What the Plan opens on: desktop yesterday to seven days ahead, phone a week from today. */
function initialRange(today: string, testInfo: TestInfo) {
  if (!isDesktop(testInfo)) return { start: today, days: 7 };
  return { start: planSpan(today).from, days: 9 };
}

/** The names of a day's dishes, in the day's order. */
const dishNames = (page: Page, date: string) =>
  day(page, date).locator('[data-cook-id] h3').allTextContents();

test('today shows tonight’s three dishes and a Rate button for the day', async ({
  page,
}, testInfo) => {
  const today = await openPlan(page);
  const panel = day(page, today);

  await expect(panel.getByRole('article')).toHaveCount(3);
  for (const name of [
    'Black bean soup with toasted cumin seed crema',
    'Burst tomato galette with corn and zucchini',
    'New York cheesecake',
  ]) {
    await expect(card(page, today, name)).toBeVisible();
  }
  // Soup has Theo's 5 stars: today shows the cook average once there is one.
  await expect(card(page, today, 'Black bean soup')).toContainText('5.0');

  // Desktop: yesterday to seven days ahead; phone: a week from today. Rate only on today.
  await expect(page.locator('[data-date]')).toHaveCount(initialRange(today, testInfo).days);
  await expect(page.getByRole('link', { name: 'Rate', exact: true })).toHaveCount(1);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath('plan.png'), fullPage: true });

  await panel.getByRole('link', { name: 'Rate', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/days/${today}/rate$`));
});

test('cards open the dish page at their cook, future and today alike', async ({ page }) => {
  const today = await openPlan(page);
  await card(page, addDays(today, 1), 'Hamburgers').getByRole('link').click();
  await expect(page).toHaveURL(/\/dishes\/d-burgers\?cook=c-18$/);

  await page.goBack();
  await card(page, today, 'New York cheesecake')
    .getByRole('link', { name: 'New York cheesecake' })
    .click();
  await expect(page).toHaveURL(/\/dishes\/d-cheesecake\?cook=c-17$/);
});

test('add an existing dish to a future day by search', async ({ page }, testInfo) => {
  test.skip(
    isDesktop(testInfo),
    'The dialog is the phone’s; the desktop adds from the recipe box.',
  );
  const today = await openPlan(page);
  const thu = addDays(today, 2);
  const field = await openAdd(page, thu);

  await field.fill('ravi');
  const option = page.getByRole('option', { name: /Ravioli/ });
  await expect(option).toBeVisible();
  // Dish average and last cooked.
  await expect(option).toContainText(/5\.0 · 3 days ago/);
  // "Ravioli" exists, so there is no "add as new" row for it… but "ravi" is not exact.
  await expect(page.getByRole('option', { name: 'Add "ravi" as a new dish' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('plan-search.png'), fullPage: true });

  await field.press('Enter');
  await expect(card(page, thu, 'Ravioli')).toBeVisible();
  await expect(addDialog(page)).toContainText('On this day: Ravioli');
  // The dialog stays open, the field cleared, for another dish.
  await expect(field).toBeVisible();
  await expect(field).toHaveValue('');
  await expect(field).toBeFocused();

  // An exact name hides the "add as new" row; Escape closes the dialog.
  await field.fill('hamburgers');
  await expect(page.getByRole('option', { name: /Hamburgers/ })).toBeVisible();
  await expect(page.getByRole('option', { name: /as a new dish/ })).toHaveCount(0);
  await field.press('Escape');
  await expect(addDialog(page)).toHaveCount(0);
  await expect(day(page, thu).getByRole('article')).toHaveCount(1);
});

test('the search finds a dish by a tag as well as by its name', async ({ page }, testInfo) => {
  const today = await openPlan(page);
  const field = await startAdding(page, testInfo, addDays(today, 3));
  // Tagged Beef (design section 5, Tags); neither name has the word.
  await field.fill('beef');
  const results = adder(page, testInfo);
  await expect(results).toContainText('Pot roast');
  await expect(results).toContainText('Hamburgers');
  await expect(results).not.toContainText('Miso salmon');
});

test('create a new dish by name from the search', async ({ page }, testInfo) => {
  test.skip(
    isDesktop(testInfo),
    'The dialog is the phone’s; the desktop adds from the recipe box.',
  );
  const today = await openPlan(page);
  const sun = addDays(today, 5);
  const field = await openAdd(page, sun);

  await field.fill('Pumpkin soup');
  const addNew = page.getByRole('option', { name: 'Add "Pumpkin soup" as a new dish' });
  await expect(addNew).toBeVisible();
  await addNew.click();
  await expect(card(page, sun, 'Pumpkin soup')).toBeVisible();
  await expect(field).toHaveValue('');

  // It is a real dish now: searching finds it, never cooked, and no "add as new".
  await field.fill('pumpkin soup');
  const found = page.getByRole('option', { name: /Pumpkin soup/ });
  await expect(found).toContainText('already on this day');
  await expect(page.getByRole('option', { name: /as a new dish/ })).toHaveCount(0);
});

test('a dish already on the day is listed but disabled', async ({ page }, testInfo) => {
  test.skip(
    isDesktop(testInfo),
    'The dialog is the phone’s; the desktop adds from the recipe box.',
  );
  const today = await openPlan(page);
  const field = await openAdd(page, today);

  await field.fill('cheese');
  const option = page.getByRole('option', { name: /New York cheesecake/ });
  await expect(option).toHaveAttribute('aria-disabled', 'true');
  await expect(option).toContainText('already on this day');
  await option.click({ force: true });
  await expect(day(page, today).getByRole('article')).toHaveCount(3);

  // A tap on the dialog keeps it open; a tap outside closes it.
  await addDialog(page).getByRole('heading').click();
  await expect(field).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(addDialog(page)).toHaveCount(0);
});

test('move a dish to another day with the card menu', async ({ page }) => {
  const today = await openPlan(page);
  const wed = addDays(today, 1);
  const thu = addDays(today, 2);

  await day(page, wed).getByRole('button', { name: 'Actions for Hamburgers' }).click();
  await page.getByRole('menuitem', { name: 'Move to another day' }).click();
  const dialog = page.getByRole('dialog', { name: 'Move Hamburgers' });
  await dialog.getByLabel(/^From /).fill(thu);
  await dialog.getByRole('button', { name: 'Move' }).click();

  await expect(dialog).toBeHidden();
  await expect(card(page, thu, 'Hamburgers')).toBeVisible();
  await expect(day(page, wed).getByRole('article')).toHaveCount(0);
});

test('remove a dish: no confirmation without activity, one with', async ({ page }) => {
  const today = await openPlan(page);
  const fri = addDays(today, 3);

  // Planned, untouched: removed straight away.
  await day(page, fri).getByRole('button', { name: 'Actions for Ravioli' }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(day(page, fri).getByRole('article')).toHaveCount(0);

  // Tonight's soup has a rating: asks first, says what will be lost.
  const soup = 'Black bean soup with toasted cumin seed crema';
  await page.getByRole('button', { name: `Actions for ${soup}` }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  const confirm = page.getByRole('dialog', { name: new RegExp(`^Remove ${soup}`) });
  await expect(confirm).toContainText('This deletes 1 rating.');
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(card(page, today, soup)).toBeVisible();

  await page.getByRole('button', { name: `Actions for ${soup}` }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await confirm.getByRole('button', { name: 'Remove' }).click();
  await expect(card(page, today, soup)).toHaveCount(0);
  await expect(day(page, today).getByRole('article')).toHaveCount(2);
});

test('Show more and Earlier extend the range; past days show summaries', async ({
  page,
}, testInfo) => {
  const today = await openPlan(page);
  const { start, days: n } = initialRange(today, testInfo);
  const days = page.locator('[data-date]');
  await expect(days).toHaveCount(n);
  await expect(days.first()).toHaveAttribute('data-date', start);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    formatRange(start, addDays(start, n - 1)),
  );

  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(days).toHaveCount(n + 7);
  await expect(days.last()).toHaveAttribute('data-date', addDays(start, n + 6));

  await page.getByRole('button', { name: 'Earlier' }).click();
  await expect(days).toHaveCount(n + 14);
  await expect(days.first()).toHaveAttribute('data-date', addDays(start, -7));
  await page.getByRole('button', { name: 'Earlier' }).click();
  await expect(days).toHaveCount(n + 21);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    formatRange(addDays(start, -14), addDays(start, n + 6)),
  );

  // Past cook with no activity: greyed, "No feedback".
  const muted = isDesktop(testInfo) ? /cp-dish-row--muted/ : /cp-dish-card--muted/;
  const shakshuka = card(page, addDays(today, -8), 'Shakshuka');
  await expect(shakshuka).toHaveClass(muted);
  await expect(shakshuka).toContainText('No feedback');

  // Past cook with activity: the cook average, and on a phone the rating count
  // and made by (a desktop dish row leaves those to the dish page); opens the summary.
  const gnocchi = card(page, addDays(today, -1), 'Sheet-pan gnocchi with sausage');
  await expect(gnocchi).toContainText('3.5');
  if (isDesktop(testInfo)) {
    await expect(gnocchi).not.toContainText('(2)');
    await expect(gnocchi).not.toContainText('Made by');
  } else {
    await expect(gnocchi).toContainText('(2)');
    await expect(gnocchi).toContainText('Made by Penny');
  }
  await expect(gnocchi).not.toHaveClass(muted);
  // Past days have no day-level Rate, but keep "+ add".
  await expect(page.getByRole('link', { name: 'Rate', exact: true })).toHaveCount(1);
  await expect(
    day(page, addDays(today, -1)).getByRole('button', { name: /^Add a dish to / }),
  ).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath('plan-extended.png'), fullPage: true });

  await gnocchi.getByRole('link').click();
  await expect(page).toHaveURL(/\/dishes\/d-gnocchi\?cook=c-14$/);
});

// --- The desktop worktop (design 6.1): day rows beside the recipe box.

test('every dish is a row with its name in full, and nothing scrolls inside a day (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'The phone keeps its list of dish cards.');
  const today = await openPlan(page);

  // Yesterday, today and the next seven days, oldest at the top.
  const days = page.locator('[data-date]');
  await expect(days).toHaveCount(9);
  await expect(days.first()).toHaveAttribute('data-date', addDays(today, -1));
  await expect(days.last()).toHaveAttribute('data-date', addDays(today, 7));

  // Tonight's three dishes are equal rows of one meal card, one under
  // another, each the card's full width.
  const tonight = day(page, today);
  const rows = tonight.getByRole('article');
  await expect(rows).toHaveCount(3);
  const boxes = await rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
  expect(boxes[1]!.top).toBeGreaterThanOrEqual(boxes[0]!.bottom);
  expect(boxes[2]!.top).toBeGreaterThanOrEqual(boxes[1]!.bottom);
  expect(Math.round(boxes[1]!.left)).toBe(Math.round(boxes[0]!.left));
  expect(Math.round(boxes[2]!.left)).toBe(Math.round(boxes[0]!.left));
  expect(Math.round(boxes[0]!.width)).toBe(Math.round(boxes[1]!.width));
  const card = (await tonight.locator('[data-meal]').boundingBox())!;
  expect(boxes[0]!.width).toBeGreaterThan(card.width * 0.9);
  // Today's Rate button is at the end of the last row, before its menu.
  await expectRateBeforeLastMenu(rows);
  // The menus line up down the page: every dish's and every note's, today's too.
  const menuLefts = await page
    .locator('[data-date] .cp-menu')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)));
  expect(menuLefts.length).toBeGreaterThan(3);
  expect(new Set(menuLefts).size).toBe(1);

  // Every name is whole: not clamped to a number of lines, not cut off.
  const cut = await page.locator('[data-date] h3').evaluateAll((names) =>
    names
      .filter((h) => {
        const style = getComputedStyle(h);
        return (
          style.webkitLineClamp !== 'none' ||
          style.whiteSpace === 'nowrap' ||
          h.scrollWidth > h.clientWidth + 1 ||
          h.scrollHeight > h.clientHeight + 1
        );
      })
      .map((h) => h.textContent),
  );
  expect(cut).toEqual([]);
  await expect(tonight).toContainText('Black bean soup with toasted cumin seed crema');

  // Nothing in a day scrolls or hides what does not fit.
  const clipped = await days.evaluateAll((els) =>
    els
      .flatMap((el) => [el, ...el.querySelectorAll('*')])
      .filter((el) => {
        const style = getComputedStyle(el);
        const hides = [style.overflowX, style.overflowY].some((o) => o !== 'visible');
        return (
          hides && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
        );
      })
      .map((el) => el.className),
  );
  expect(clipped).toEqual([]);

  // Every dish's menu is shown without pointing at it.
  const menus = tonight.getByRole('button', { name: /^Actions for / });
  await expect(menus).toHaveCount(3);
  const opacity = await menus.evaluateAll((els) =>
    els.map((el) => {
      let o = 1;
      for (let n: Element | null = el; n; n = n.parentElement)
        o *= Number(getComputedStyle(n).opacity);
      return o;
    }),
  );
  expect(opacity).toEqual([1, 1, 1]);

  // A note is a line with its menu; a day with nothing says so.
  await expect(day(page, addDays(today, 2))).toContainText('Out: Thai place');
  await expect(day(page, addDays(today, 2)).getByRole('article')).toHaveCount(0);
  await expect(
    day(page, addDays(today, 5)).getByRole('button', { name: 'Nothing planned' }),
  ).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath('worktop.png') });
});

test('a dish’s menu is fully in view on a five-dish day (desktop)', async ({ page }, testInfo) => {
  test.skip(!isDesktop(testInfo), 'The phone’s cards are one to a line.');
  const today = await openPlan(page);
  // The last day of the span, at the bottom of the page.
  const last = addDays(today, 7);
  const dishes = ['Lemon pasta', 'Miso salmon', 'Red lentil dal', 'Mac and cheese', 'Lamb kofta'];
  await pickDay(page, last);
  // All five are suggested dishes, and the dal is the seventh: behind "1 more suggested".
  await showAllSuggested(page);
  for (const name of dishes) {
    await recipeBox(page)
      .getByRole('button', { name: `Add ${name}`, exact: true })
      .click();
    await expect(card(page, last, name)).toBeVisible();
  }
  await recipeBox(page).getByRole('button', { name: 'Done' }).click();
  expect(await dishNames(page, last)).toEqual(dishes);
  // Five rows, one under another; the day grew, and nothing in it scrolls.
  const rows = await day(page, last)
    .getByRole('article')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  expect(new Set(rows).size).toBe(5);

  const viewport = page.viewportSize()!;
  const inView = async (menu: Locator) => {
    const box = (await menu.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    // Nothing covers or cuts off its actions: each is what is under the pointer, end to end.
    for (const item of await menu.getByRole('menuitem').all()) {
      const covered = await item.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const y = r.top + r.height / 2;
        return [r.left + 10, r.left + r.width / 2, r.right - 10].some(
          (x) => !el.contains(document.elementFromPoint(x, y)),
        );
      });
      expect(covered).toBe(false);
    }
    return box;
  };

  // The last dish, with its menu button at the bottom of the window: the menu opens upward.
  const lastButton = day(page, last).getByRole('button', { name: 'Actions for Lamb kofta' });
  await lastButton.evaluate((el) =>
    window.scrollBy(0, el.getBoundingClientRect().bottom - window.innerHeight + 6),
  );
  await lastButton.click();
  const menu = page.getByRole('menu', { name: 'Actions for Lamb kofta' });
  await expect(menu.getByRole('menuitem')).toHaveCount(2);
  const up = await inView(menu);
  const button = (await lastButton.boundingBox())!;
  expect(up.y + up.height).toBeLessThanOrEqual(button.y + 1);
  await page.screenshot({ path: testInfo.outputPath('menu-five-dishes.png') });
  // Escape closes the menu and nothing else.
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // The first dish: the menu opens downward, over the rows under it.
  await day(page, last).getByRole('button', { name: 'Actions for Lemon pasta' }).click();
  const down = page.getByRole('menu', { name: 'Actions for Lemon pasta' });
  await inView(down);
  await down.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(card(page, last, 'Lemon pasta')).toHaveCount(0);
  expect(await dishNames(page, last)).toEqual(dishes.slice(1));
});

test('"+" picks a day; the recipe box adds to it with Add, and says Added (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'A phone adds through the day’s dialog.');
  const today = await openPlan(page);
  const tomorrow = addDays(today, 1);
  const sun = addDays(today, 5); // nothing planned
  const box = recipeBox(page);

  // Nothing is being added to until a day is picked: no Add buttons.
  await expect(box.getByRole('heading', { level: 2 })).toHaveText('What could go on the plan');
  await expect(box).toContainText('Recipe box');
  await expect(box.getByRole('listitem').first()).toBeVisible();
  await expect(box.getByRole('button', { name: /^Add / })).toHaveCount(0);
  await expect(page.locator('[data-picked]')).toHaveCount(0);
  const before = await page
    .locator('[data-date]')
    .evaluateAll((els) => els.map((el) => JSON.stringify(el.getBoundingClientRect())));

  // Clicking the empty day picks it, like its "+": outlined, in the address,
  // and the recipe box is headed with the day. The days do not move.
  await day(page, sun).getByRole('button', { name: 'Nothing planned' }).click();
  await expect(day(page, sun)).toHaveAttribute('data-picked', 'true');
  await expect(page).toHaveURL(new RegExp(`/\\?day=${sun}$`));
  await expect(box.getByRole('heading', { level: 2 })).toHaveText(
    `${formatWeekdayLong(sun)}, ${formatMonthDay(sun)}`,
  );
  await expect(box).toContainText('Adding to');
  await expect(box).toContainText('Nothing planned yet');
  await expect(box.getByRole('searchbox')).toBeFocused();
  const after = await page
    .locator('[data-date]')
    .evaluateAll((els) => els.map((el) => JSON.stringify(el.getBoundingClientRect())));
  expect(after).toEqual(before);
  await page.screenshot({ path: testInfo.outputPath('worktop-picked.png') });

  // Add puts the dish on the day; the button then says Added and does nothing more.
  await box.getByRole('button', { name: 'Add Lemon pasta', exact: true }).click();
  await expect(card(page, sun, 'Lemon pasta')).toBeVisible();
  const added = box.getByRole('button', { name: 'Added Lemon pasta', exact: true });
  await expect(added).toHaveText('Added');
  await expect(added).toHaveAttribute('aria-disabled', 'true');
  await expect(box).toContainText('On this day: Lemon pasta');
  await added.click({ force: true });
  await expect(day(page, sun).getByRole('article')).toHaveCount(1);

  // The day stays picked for the next dish, which goes last.
  await expect(day(page, sun)).toHaveAttribute('data-picked', 'true');
  await box.getByRole('button', { name: 'Add Miso salmon', exact: true }).click();
  await expect.poll(() => dishNames(page, sun)).toEqual(['Lemon pasta', 'Miso salmon']);
  // A dish on an upcoming day says which.
  await expect(boxDish(page, 'Lemon pasta')).toContainText(
    `On ${formatWeekday(sun)}, ${formatMonthDay(sun)}`,
  );

  // "+" on another day moves the pick there. A dish already on that day says
  // Added; one on another day can still be added.
  await pickDay(page, tomorrow);
  await expect(day(page, sun)).not.toHaveAttribute('data-picked', /.*/);
  await expect(page).toHaveURL(new RegExp(`/\\?day=${tomorrow}$`));
  await expect(box).toContainText('On this day: Hamburgers');
  await expect(box.getByRole('button', { name: 'Added Hamburgers', exact: true })).toBeVisible();
  await expect(box.getByRole('button', { name: 'Add Lemon pasta', exact: true })).toBeVisible();

  // Done ends it.
  await box.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('[data-picked]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await expect(box.getByRole('heading', { level: 2 })).toHaveText('What could go on the plan');
  await expect(box.getByRole('button', { name: /^Add / })).toHaveCount(0);

  // So does Escape.
  await pickDay(page, sun);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-picked]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);

  // Kept on the server; the fake starts again from the fixtures on every load.
  if (process.env.E2E_API !== 'fake') {
    await page.reload();
    await expect.poll(() => dishNames(page, sun)).toEqual(['Lemon pasta', 'Miso salmon']);
  }
});

test('the rating sheet opens over the Plan with the day still picked (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'On a phone the sheet is a page of its own.');
  const today = await openPlan(page);
  const sun = addDays(today, 5);
  await pickDay(page, sun);

  await day(page, today).getByRole('link', { name: 'Rate', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Tonight' });
  await expect(sheet).toBeVisible();
  // Under the sheet the Plan is as it was.
  await expect(day(page, sun)).toHaveAttribute('data-picked', 'true');
  // Escape closes the sheet, not the pick.
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/\\?day=${sun}$`));
  await expect(day(page, sun)).toHaveAttribute('data-picked', 'true');
  await expect(recipeBox(page)).toContainText('Adding to');
});

test('the recipe box’s search finds dishes, adds on Enter and offers a new dish (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'A phone searches in the day’s dialog.');
  const today = await openPlan(page);
  const sun = addDays(today, 5);
  const box = recipeBox(page);
  const items = box.getByRole('listitem');
  const addNew = box.getByRole('button', { name: /as a new dish$/ });

  // Browsing: the suggested dishes, then every other dish, newest added first;
  // the search replaces both lists with its results.
  await expect(box).toContainText('Suggested');
  await expect(box).toContainText('Other dishes');
  await expect(items.first()).toContainText('Mac and cheese');
  const browse = box.getByRole('searchbox');
  await browse.fill('ravi');
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('Ravioli');
  await expect(box).toContainText('Search results');
  await expect(box).not.toContainText('Suggested');
  await expect(addNew).toHaveCount(0);
  await browse.press('Enter');
  await browse.fill('');
  await expect(items.first()).toContainText('Mac and cheese');
  await expect(day(page, sun).getByRole('article')).toHaveCount(0);

  // With a day picked, Enter adds the first result and clears the field.
  const field = await pickDay(page, sun);
  await field.fill('ravi');
  await expect(items).toHaveCount(1);
  await expect(box.getByRole('button', { name: 'Add "ravi" as a new dish' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('worktop-search.png') });
  await field.press('Enter');
  await expect(card(page, sun, 'Ravioli')).toBeVisible();
  await expect(field).toHaveValue('');
  await expect(field).toBeFocused();
  await expect(box).toContainText('On this day: Ravioli');

  // Names starting with the text come first. An exact name is not offered as new.
  await field.fill('ch');
  await expect(items.first()).toContainText('Chicken makhani');
  await field.fill('hamburgers');
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('Hamburgers');
  await expect(addNew).toHaveCount(0);

  // The last row adds the text as a new dish, with only its name.
  await field.fill('Pumpkin soup');
  await expect(box).toContainText('No dishes match');
  await box.getByRole('button', { name: 'Add "Pumpkin soup" as a new dish' }).click();
  await expect(card(page, sun, 'Pumpkin soup')).toBeVisible();
  await expect(field).toHaveValue('');
  // It is a real dish now, the newest: first of the other dishes, and Added.
  await expect(otherDishes(page).first()).toContainText('Pumpkin soup');
  await field.fill('pumpkin soup');
  await expect(box.getByRole('button', { name: 'Added Pumpkin soup', exact: true })).toBeVisible();
  await expect(addNew).toHaveCount(0);
  // Enter skips a dish that is already on the day.
  await field.press('Enter');
  await expect(field).toHaveValue('pumpkin soup');
  await expect.poll(() => dishNames(page, sun)).toEqual(['Ravioli', 'Pumpkin soup']);
});

test('an archived dish comes last in the recipe box’s search; adding it restores it (desktop)', async ({
  page,
  request,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'A phone searches in the day’s dialog.');
  test.skip(process.env.E2E_API === 'fake', 'Archives a dish on the server before the page loads.');
  expect((await request.post('/api/dishes/d-tacos/archive')).ok()).toBe(true);
  const today = await openPlan(page);
  const sun = addDays(today, 5);
  const box = recipeBox(page);

  // Not in the box's list of all dishes.
  await expect(box.getByRole('listitem').first()).toBeVisible();
  await expect(boxDish(page, 'Shrimp tacos')).toHaveCount(0);
  // Found by search, after the others, marked.
  const field = await pickDay(page, sun);
  await field.fill('a');
  await expect(box.getByRole('listitem').last()).toContainText('Shrimp tacos');
  await expect(box.getByRole('listitem').last()).toContainText('Archived');
  await box.getByRole('button', { name: 'Add Shrimp tacos', exact: true }).click();
  await expect(card(page, sun, 'Shrimp tacos')).toBeVisible();
  // Restored: back among all dishes.
  await expect(field).toHaveValue('');
  await expect(boxDish(page, 'Shrimp tacos')).toHaveCount(1);
  await expect(boxDish(page, 'Shrimp tacos')).not.toContainText('Archived');
});

test('a click on a recipe box dish opens its dish page and changes nothing (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'The phone has no recipe box.');
  const today = await openPlan(page);
  const sun = addDays(today, 5);
  const box = recipeBox(page);
  const planned = () => page.locator('[data-date]').getByRole('article').count();
  const count = await planned();

  // Browsing.
  await box.getByRole('link', { name: 'Lemon pasta' }).click();
  await expect(page).toHaveURL(/\/dishes\/d-lemon-pasta$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Lemon pasta' })).toBeVisible();
  await page.goBack();
  await expect(day(page, today)).toBeVisible();
  expect(await planned()).toBe(count);

  // With a day picked it still opens the dish, and adds nothing.
  await pickDay(page, sun);
  await box.getByRole('link', { name: 'Miso salmon' }).click();
  await expect(page).toHaveURL(/\/dishes\/d-salmon$/);
  // Back from the dish page, the day is still picked.
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/\\?day=${sun}$`));
  await expect(day(page, sun)).toHaveAttribute('data-picked', 'true');
  await expect(box).toContainText('Adding to');
  await expect(box.getByRole('button', { name: 'Add Miso salmon', exact: true })).toBeVisible();
  await expect(day(page, sun).getByRole('article')).toHaveCount(0);
  expect(await planned()).toBe(count);

  // A day picked beyond the first span is still in view on the way back.
  await page.getByRole('button', { name: 'Show more' }).click();
  const later = addDays(today, 10);
  await pickDay(page, later);
  await box.getByRole('link', { name: 'Miso salmon' }).click();
  await expect(page).toHaveURL(/\/dishes\/d-salmon$/);
  await page.goBack();
  await expect(day(page, later)).toHaveAttribute('data-picked', 'true');
  await expect(page.locator('[data-date]')).toHaveCount(16);
});

test('suggested dishes lead the recipe box, each with its reason (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'Suggested dishes are the desktop Plan’s.');
  const today = await openPlan(page);
  const sun = addDays(today, 5);
  const box = recipeBox(page);
  const suggested = suggestedRows(page);
  const others = otherDishes(page);

  // Six rows first, the most likely first, each with its reason as its line:
  // a fresh food shared with a planned dinner (which is named by its day),
  // added lately and never had, or liked and not had for a while.
  await expect(box).toContainText('For the week ahead');
  const tomorrows = `${formatWeekdayLong(addDays(today, 1))}’s dinner`;
  await expect(suggested).toHaveText([
    new RegExp(`Mac and cheese\\s*Uses cheddar and butter, like ${tomorrows}$`),
    /Shrimp tacos\s*Uses sour cream, like tonight’s dinner$/,
    /Lamb kofta\s*Uses onion, like tonight’s dinner$/,
    /Lemon pasta\s*Added yesterday$/,
    /Miso salmon\s*Added 4 days ago$/,
    /Pot roast\s*4\.6\s*last had 5 weeks ago$/,
  ]);
  // Rows one to a line, with each shared food picked out. Never a score or "recommended".
  await expect(suggested.first().locator('.cp-dish-row')).toHaveCount(1);
  await expect(suggested.first().locator('b')).toHaveText(['cheddar', 'butter']);
  await expect(suggested.nth(5).getByLabel('Average 4.6 out of 5')).toBeVisible();
  const tops = await suggested.evaluateAll((els) =>
    els.map((el) => Math.round(el.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBe(6);
  await expect(box).not.toContainText(/recommend/i);
  await page.screenshot({ path: testInfo.outputPath('worktop-suggested.png') });

  // The other dishes follow as cards under their own heading, and repeat none
  // of the suggested ones, the one held back included.
  await expect(box).toContainText('Other dishes');
  await expect(box).not.toContainText('All dishes');
  await expect(others).toHaveCount(10);
  await expect(others.first().locator('.cp-dish-card--stack')).toHaveCount(1);
  for (const name of [
    'Lemon pasta',
    'Miso salmon',
    'Mac and cheese',
    'Lamb kofta',
    'Pot roast',
    'Shrimp tacos',
    'Red lentil dal',
  ]) {
    await expect(others.filter({ hasText: name })).toHaveCount(0);
  }
  await expect(boxDish(page, 'Red lentil dal')).toHaveCount(0);

  // A click on a row opens the dish and changes nothing.
  const planned = () => page.locator('[data-date]').getByRole('article').count();
  const count = await planned();
  await suggested.getByRole('link', { name: 'Lamb kofta' }).click();
  await expect(page).toHaveURL(/\/dishes\/d-kofta$/);
  await page.goBack();
  await expect(suggested).toHaveCount(6);
  expect(await planned()).toBe(count);

  // Six show, then one quiet control with the number left. It shows the rest,
  // and they stay shown while a day is picked and done with.
  await box.getByRole('button', { name: '1 more suggested' }).click();
  await expect(suggested).toHaveCount(7);
  await expect(suggested.last()).toHaveText(/Red lentil dal\s*Added 9 days ago$/);
  await expect(box.getByRole('button', { name: /more suggested$/ })).toHaveCount(0);
  await pickDay(page, sun);
  await expect(suggested).toHaveCount(7);
  // Picking a day changes nothing about them: they are for the whole week.
  await expect(suggested.first()).toContainText('Mac and cheese');
  await expect(suggested.nth(2)).toContainText('Uses onion, like tonight’s dinner');

  // A search replaces both lists; clearing it brings them back.
  const field = box.getByRole('searchbox');
  await field.fill('ravi');
  await expect(box.getByRole('listitem')).toHaveCount(1);
  await expect(box.getByRole('list', { name: 'Suggested' })).toHaveCount(0);
  await expect(box).not.toContainText('For the week ahead');
  await field.fill('');
  await expect(suggested).toHaveCount(7);
  await box.getByRole('button', { name: 'Done' }).click();
  await expect(suggested).toHaveCount(7);

  // Until the Plan is left: back on it, six show again.
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Dishes' })
    .click();
  await expect(page).toHaveURL(/\/dishes$/);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Plan' }).click();
  await expect(suggested).toHaveCount(6);
  await expect(box.getByRole('button', { name: '1 more suggested' })).toBeVisible();
});

test('a suggested dish just put on a day holds its place until the day is done with (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'Suggested dishes are the desktop Plan’s.');
  const today = await openPlan(page);
  const sun = addDays(today, 5);
  const last = addDays(today, 7);
  const box = recipeBox(page);
  const suggested = suggestedRows(page);
  const others = otherDishes(page);
  const names = () =>
    suggested.evaluateAll((els) => els.map((el) => el.querySelector('h3')?.textContent ?? ''));
  const before = [
    'Mac and cheese',
    'Shrimp tacos',
    'Lamb kofta',
    'Lemon pasta',
    'Miso salmon',
    'Pot roast',
  ];
  await expect.poll(names).toEqual(before);

  // With a day picked every row has Add. Add puts the dish on the day; its row
  // stays where it was, dimmed, saying the day in place of its reason, and Added.
  await pickDay(page, sun);
  await expect(suggested.getByRole('button', { name: /^Add / })).toHaveCount(6);
  await suggested.getByRole('button', { name: 'Add Lamb kofta', exact: true }).click();
  await expect(card(page, sun, 'Lamb kofta')).toBeVisible();
  const held = suggested.nth(2);
  const added = held.getByRole('button', { name: 'Added Lamb kofta', exact: true });
  await expect(added).toHaveText('Added');
  await expect(added).toHaveAttribute('aria-disabled', 'true');
  await expect(held).toHaveAttribute('data-dimmed', 'true');
  await expect(held).toContainText(`On ${formatWeekday(sun)}, ${formatMonthDay(sun)}`);
  await expect(held).not.toContainText('Uses onion');
  // The others are worked out again around it, and it takes one of the six places.
  expect(await names()).toEqual(before);
  await expect(box.getByRole('button', { name: '1 more suggested' })).toBeVisible();
  await expect(others.filter({ hasText: 'Lamb kofta' })).toHaveCount(0);
  await expect(box).toContainText('On this day: Lamb kofta');
  await page.screenshot({ path: testInfo.outputPath('worktop-suggested-added.png') });
  // Added does nothing more.
  await added.click({ force: true });
  await expect(day(page, sun).getByRole('article')).toHaveCount(1);

  // Done lets go of it: it is no longer a suggested dish, the next one moves
  // up, and it is among the other dishes with its day, like any planned dish.
  await box.getByRole('button', { name: 'Done' }).click();
  await expect
    .poll(names)
    .toEqual([
      'Mac and cheese',
      'Shrimp tacos',
      'Lemon pasta',
      'Miso salmon',
      'Pot roast',
      'Red lentil dal',
    ]);
  await expect(box.getByRole('button', { name: /more suggested$/ })).toHaveCount(0);
  await expect(others.filter({ hasText: 'Lamb kofta' })).toContainText(
    `On ${formatWeekday(sun)}, ${formatMonthDay(sun)}`,
  );

  // Dragged onto a day while none is picked, a row holds its place the same
  // way, until a day is picked.
  await suggested.filter({ hasText: 'Miso salmon' }).dragTo(day(page, last));
  await expect(card(page, last, 'Miso salmon')).toBeVisible();
  await expect(suggested.nth(3)).toContainText('Miso salmon');
  await expect(suggested.nth(3)).toContainText(
    `On ${formatWeekday(last)}, ${formatMonthDay(last)}`,
  );
  await expect(suggested.nth(3)).toHaveAttribute('data-dimmed', 'true');
  await expect(suggested).toHaveCount(6);
  await pickDay(page, sun);
  await expect(suggested.filter({ hasText: 'Miso salmon' })).toHaveCount(0);
  await expect(suggested).toHaveCount(5);
  // Another day picked lets go as Done does: add one, then move the pick.
  await suggested.getByRole('button', { name: 'Add Pot roast', exact: true }).click();
  await expect(
    suggested.getByRole('button', { name: 'Added Pot roast', exact: true }),
  ).toBeVisible();
  await pickDay(page, last);
  await expect(suggested.filter({ hasText: 'Pot roast' })).toHaveCount(0);
  await expect(others.filter({ hasText: 'Pot roast' })).toHaveCount(1);
  // So does Escape.
  await suggested.getByRole('button', { name: 'Add Shrimp tacos', exact: true }).click();
  await expect(
    suggested.getByRole('button', { name: 'Added Shrimp tacos', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-picked]')).toHaveCount(0);
  await expect(suggested.filter({ hasText: 'Shrimp tacos' })).toHaveCount(0);

  // Taken off its day again, a dish is suggested again.
  await card(page, sun, 'Lamb kofta')
    .getByRole('button', { name: 'Actions for Lamb kofta' })
    .click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(card(page, sun, 'Lamb kofta')).toHaveCount(0);
  await expect(suggested.filter({ hasText: 'Lamb kofta' })).toContainText('Uses onion');
});

test('in a narrower window a suggested dish’s reason is one line while a day is picked (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'Suggested dishes are the desktop Plan’s.');
  // Under about 1200px the box is all rows, and Add leaves a row's line half the box.
  await page.setViewportSize({ width: 1024, height: 768 });
  const today = await openPlan(page);
  const sun = addDays(today, 5);
  const box = recipeBox(page);
  const suggested = suggestedRows(page);
  await expect(suggested).toHaveCount(6);
  const mac = suggested.filter({ hasText: 'Mac and cheese' });
  const line = mac.locator('.cp-dish-row__meta');
  const sentence = line.locator('span').last();
  const whole = `Uses cheddar and butter, like ${formatWeekdayLong(addDays(today, 1))}’s dinner`;
  const cut = () => sentence.evaluate((el) => el.scrollWidth > el.clientWidth);
  const heights = () =>
    suggested.evaluateAll((rows) =>
      rows.map((row) => row.querySelector('.cp-dish-row__meta')!.getBoundingClientRect().height),
    );

  // Browsing: a reason wraps as it needs, and none is cut.
  const browsing = await heights();
  const oneLine = browsing[3]!; // "Added yesterday"
  expect(browsing[0]).toBeGreaterThan(oneLine * 1.5);
  expect(await cut()).toBe(false);
  await expect(line).toHaveText(whole);
  await expect(suggested.locator('.cp-dish-row--one-line')).toHaveCount(0);

  // A day picked: every suggested row's reason is one line high. The one that
  // does not fit is cut short with an ellipsis, and all of it is still in the page.
  await pickDay(page, sun);
  await expect(suggested.getByRole('button', { name: /^Add / })).toHaveCount(6);
  for (const height of await heights()) expect(height).toBeLessThan(oneLine * 1.5);
  expect(await cut()).toBe(true);
  await expect(sentence).toHaveCSS('text-overflow', 'ellipsis');
  await expect(line).toHaveText(whole);
  await expect(mac.locator('b')).toHaveText(['cheddar', 'butter']);
  // A liked and rested dish keeps its score whole before the words.
  const roast = suggested.filter({ hasText: 'Pot roast' });
  await expect(roast.getByLabel('Average 4.6 out of 5')).toBeVisible();
  await expect(roast.locator('.cp-dish-row__meta')).toHaveText(/4\.6\s*last had 5 weeks ago$/);
  // Only the suggested rows: the other dishes' lines are as they were.
  await expect(otherDishes(page).first()).toBeVisible();
  await expect(otherDishes(page).locator('.cp-dish-row--one-line')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('worktop-1024-suggested-picked.png') });

  // Done with the day: the reasons wrap again.
  await box.getByRole('button', { name: 'Done' }).click();
  await expect(suggested.locator('.cp-dish-row--one-line')).toHaveCount(0);
  expect(await heights()).toEqual(browsing);

  // From 1200px a reason is never cut, with a day picked or not.
  await page.setViewportSize({ width: 1440, height: 900 });
  await pickDay(page, sun);
  await expect(suggested.getByRole('button', { name: /^Add / })).toHaveCount(6);
  await expect(suggested.locator('.cp-dish-row--one-line')).toHaveCount(0);
  expect(await cut()).toBe(false);
});

test('the phone’s Plan and its add dialog have no suggested dishes', async ({ page }, testInfo) => {
  test.skip(isDesktop(testInfo), 'The desktop has them in its recipe box.');
  let asked = false;
  page.on('request', (r) => {
    if (r.url().includes('/api/suggestions')) asked = true;
  });
  const today = await openPlan(page);
  const field = await openAdd(page, addDays(today, 5));
  const dialog = addDialog(page);
  await expect(dialog).toContainText('Nothing planned yet');
  await expect(dialog).not.toContainText('Suggested');
  await expect(page.getByRole('list', { name: 'Suggested' })).toHaveCount(0);
  await expect(page.getByText('For the week ahead')).toHaveCount(0);
  // It is still a search: nothing is listed until something is typed.
  await expect(dialog.getByRole('option')).toHaveCount(0);
  await field.fill('lemon');
  await expect(dialog.getByRole('option', { name: /Lemon pasta/ })).toBeVisible();
  await expect(dialog).not.toContainText('Added yesterday');
  expect(asked).toBe(false);
});

test('drag a dish from the recipe box onto a day (desktop)', async ({ page }, testInfo) => {
  test.skip(!isDesktop(testInfo), 'Mouse dragging is desktop.');
  const today = await openPlan(page);
  const tomorrow = addDays(today, 1);
  const sun = addDays(today, 5);
  const box = recipeBox(page);
  await expect(box.getByRole('listitem').first()).toBeVisible();

  // Onto an empty day, with no day picked: it is added there.
  await boxDish(page, 'Lemon pasta').dragTo(day(page, sun));
  await expect(card(page, sun, 'Lemon pasta')).toBeVisible();
  await expect(page.locator('[data-picked]')).toHaveCount(0);
  // The box still has it, now saying where it is.
  await expect(boxDish(page, 'Lemon pasta')).toContainText(`On ${formatWeekday(sun)}`);

  // Between a day's dishes it lands where the line shows: before the Hamburgers.
  const burgers = day(page, tomorrow).locator('.plan-drag').filter({ hasText: 'Hamburgers' });
  await boxDish(page, 'Miso salmon').hover();
  await page.mouse.down();
  await burgers.hover({ position: { x: 30, y: 12 } });
  await burgers.hover({ position: { x: 32, y: 14 } });
  await expect(burgers).toHaveAttribute('data-drop-mark', 'before');
  await expect(day(page, tomorrow)).toHaveAttribute('data-drop-over', 'true');
  await page.screenshot({ path: testInfo.outputPath('dragging-from-box.png') });
  await page.mouse.up();
  await expect.poll(() => dishNames(page, tomorrow)).toEqual(['Miso salmon', 'Hamburgers']);

  // Dropped on the day but not between its dishes, it goes last. (The dal is
  // the seventh suggested dish, so it is behind "more suggested" until asked for.)
  await showAllSuggested(page);
  await boxDish(page, 'Red lentil dal').dragTo(day(page, tomorrow).locator('header'));
  await expect
    .poll(() => dishNames(page, tomorrow))
    .toEqual(['Miso salmon', 'Hamburgers', 'Red lentil dal']);

  // A day that already has the dish is dimmed and refuses it.
  await boxDish(page, 'Hamburgers').hover();
  await page.mouse.down();
  await day(page, tomorrow).hover({ position: { x: 40, y: 20 } });
  await expect(day(page, tomorrow)).toHaveAttribute('data-drop', 'no');
  await expect(day(page, sun)).toHaveAttribute('data-drop', 'ok');
  await page.mouse.up();
  await boxDish(page, 'Hamburgers').dragTo(day(page, tomorrow));
  await expect(day(page, tomorrow).getByRole('article')).toHaveCount(3);

  if (process.env.E2E_API !== 'fake') {
    await page.reload();
    await expect
      .poll(() => dishNames(page, tomorrow))
      .toEqual(['Miso salmon', 'Hamburgers', 'Red lentil dal']);
    await expect.poll(() => dishNames(page, sun)).toEqual(['Lemon pasta']);
  }
});

test('the recipe box is cards in a wide window and a list of rows in a narrower one (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'The phone has no recipe box.');
  const today = await openPlan(page);
  const sun = addDays(today, 5);
  const box = recipeBox(page);
  // The dishes after the suggested ones: those are rows at every width.
  const items = otherDishes(page);
  await expect(items.first()).toBeVisible();
  const tops = () =>
    items.evaluateAll((els) =>
      els.slice(0, 5).map((el) => Math.round(el.getBoundingClientRect().top)),
    );

  // 1440px: the kit dish card, four across.
  await expect(items.first().locator('.cp-dish-card--stack')).toHaveCount(1);
  await expect(suggestedRows(page).first().locator('.cp-dish-row')).toHaveCount(1);
  let t = await tops();
  expect(new Set(t.slice(0, 4)).size).toBe(1);
  expect(t[4]).toBeGreaterThan(t[0]!);
  // The box stays in place while the days scroll, and scrolls inside itself.
  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(page.locator('[data-date]')).toHaveCount(16);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(box).toBeInViewport({ ratio: 0.99 });
  const scrolls = await box.evaluate((el) =>
    [...el.querySelectorAll('*')].some(
      (n) => getComputedStyle(n).overflowY === 'auto' && n.scrollHeight > n.clientHeight,
    ),
  );
  expect(scrolls).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));

  // 1024px: one dish row to a line, the name in full, and more of them in view.
  // The suggested dishes still come first under their heading, with the same control.
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(items.first().locator('.cp-dish-row')).toHaveCount(1);
  await expect(items.first().locator('.cp-dish-card')).toHaveCount(0);
  t = await tops();
  expect(new Set(t).size).toBe(5);
  await expect(suggestedRows(page)).toHaveCount(6);
  await expect(box.getByRole('button', { name: '1 more suggested' })).toBeVisible();
  await expect(box).toContainText('Other dishes');
  const visible = await box
    .getByRole('listitem')
    .evaluateAll(
      (els) => els.filter((el) => el.getBoundingClientRect().bottom <= window.innerHeight).length,
    );
  // The six suggested rows are in view. (Seven or more rows were, before the
  // suggested dishes: their headings, the reasons that wrap to a second line and
  // "more suggested" take the room of the rest.)
  expect(visible).toBeGreaterThanOrEqual(6);
  // The days are narrower; their dishes are one across, as at every width.
  const row = await day(page, today)
    .getByRole('article')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  expect(row[1]).toBeGreaterThan(row[0]!);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // With a day picked, Add is at the end of each row.
  await pickDay(page, sun);
  await page.screenshot({ path: testInfo.outputPath('worktop-1024.png') });
  const first = suggestedRows(page).first();
  const add = first.getByRole('button', { name: 'Add Mac and cheese', exact: true });
  const [rowBox, addBox] = [(await first.boundingBox())!, (await add.boundingBox())!];
  expect(addBox.x + addBox.width).toBeGreaterThan(rowBox.x + rowBox.width - 24);
  await add.click();
  await expect(card(page, sun, 'Mac and cheese')).toBeVisible();
  await expect(
    box.getByRole('button', { name: 'Added Mac and cheese', exact: true }),
  ).toBeVisible();
});

test('days name their US holiday', async ({ page }, testInfo) => {
  const { holidayOn } = await import('../../src/shared/holidays');
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.goto('/');
  // Two more weeks, so most runs include at least one holiday.
  const n = isDesktop(testInfo) ? 9 : 7;
  await page.getByRole('button', { name: /Show more/ }).click();
  await expect(page.locator('[data-date]')).toHaveCount(n + 7);
  await page.getByRole('button', { name: /Show more/ }).click();
  await expect(page.locator('[data-date]')).toHaveCount(n + 14);
  let marked = 0;
  for (const panel of await page.locator('[data-date]').all()) {
    const date = (await panel.getAttribute('data-date'))!;
    const holiday = holidayOn(date);
    if (holiday) {
      marked++;
      await expect(panel).toHaveAttribute('aria-label', new RegExp(holiday));
      await expect(panel.locator('header')).toContainText(holiday);
    }
  }
  testInfo.annotations.push({ type: 'holidays shown', description: String(marked) });
  if (marked > 0) await page.screenshot({ path: testInfo.outputPath('holidays.png') });
});

test('this device can turn the holidays off', async ({ page }, testInfo) => {
  const { holidayOn } = await import('../../src/shared/holidays');
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.goto('/');
  const n = isDesktop(testInfo) ? 9 : 7;
  await page.getByRole('button', { name: /Show more/ }).click();
  await page.getByRole('button', { name: /Show more/ }).click();
  await expect(page.locator('[data-date]')).toHaveCount(n + 14);
  const marked: { date: string; holiday: string }[] = [];
  for (const panel of await page.locator('[data-date]').all()) {
    const date = (await panel.getAttribute('data-date'))!;
    const holiday = holidayOn(date);
    if (holiday) marked.push({ date, holiday });
  }

  await page
    .getByRole('navigation', { name: 'Main' })
    .locator('visible=true')
    .getByRole('link', { name: 'Household' })
    .click();
  const toggle = page.getByRole('button', { name: 'Show holidays' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  // Food days are a separate switch and stay on.
  await expect(page.getByRole('button', { name: 'Show food days' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // Off on this device, and still off after a reload.
  await page.goto('/');
  await page.getByRole('button', { name: /Show more/ }).click();
  await page.getByRole('button', { name: /Show more/ }).click();
  await expect(page.locator('[data-date]')).toHaveCount(n + 14);
  for (const { date, holiday } of marked) {
    await expect(page.locator(`[data-date="${date}"] header`)).not.toContainText(holiday);
  }
  if (marked.length > 0) await page.screenshot({ path: testInfo.outputPath('holidays-off.png') });
  await page.goto('/household');
  await expect(page.getByRole('button', { name: 'Show holidays' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('days name their food days, unless this device turns them off', async ({ page }, testInfo) => {
  const { foodDaysOn } = await import('../../src/shared/holidays');
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.goto('/');
  // Two more weeks: a food day falls in almost every three-week stretch.
  const n = isDesktop(testInfo) ? 9 : 7;
  await page.getByRole('button', { name: /Show more/ }).click();
  await expect(page.locator('[data-date]')).toHaveCount(n + 7);
  await page.getByRole('button', { name: /Show more/ }).click();
  await expect(page.locator('[data-date]')).toHaveCount(n + 14);
  const marked: { date: string; names: string[] }[] = [];
  for (const panel of await page.locator('[data-date]').all()) {
    const date = (await panel.getAttribute('data-date'))!;
    const days = foodDaysOn(date);
    if (days.length > 0) marked.push({ date, names: days.map((d) => d.name) });
  }
  test.skip(marked.length === 0, 'No food day in the days shown.');
  for (const { date, names } of marked) {
    const panel = page.locator(`[data-date="${date}"]`);
    for (const name of names) {
      // Named in the header with its emoji, and in the label without it.
      await expect(panel.locator('header')).toContainText(name);
      await expect(panel).toHaveAttribute('aria-label', new RegExp(name.replace('.', '\\.')));
    }
  }
  await page.screenshot({ path: testInfo.outputPath('food-days.png') });

  await page
    .getByRole('navigation', { name: 'Main' })
    .locator('visible=true')
    .getByRole('link', { name: 'Household' })
    .click();
  const toggle = page.getByRole('button', { name: 'Show food days' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.screenshot({ path: testInfo.outputPath('household-device.png'), fullPage: true });

  // Off on this device, and still off after a reload.
  await page.goto('/');
  await page.getByRole('button', { name: /Show more/ }).click();
  await page.getByRole('button', { name: /Show more/ }).click();
  await expect(page.locator('[data-date]')).toHaveCount(n + 14);
  for (const { date, names } of marked) {
    const header = page.locator(`[data-date="${date}"] header`);
    for (const name of names) await expect(header).not.toContainText(name);
  }
  await page.goto('/household');
  await expect(page.getByRole('button', { name: 'Show food days' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('drag a dish to another day (desktop)', async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop',
    'Mouse dragging is desktop; phones press and hold (below).',
  );
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.goto('/');
  const today = await page.evaluate(() =>
    new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(
      new Date(),
    ),
  );
  const at = (n: number) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return page.locator(`[data-date="${d.toISOString().slice(0, 10)}"]`);
  };
  const cardIn = (day: ReturnType<typeof at>, name: string) =>
    day.locator('.plan-drag').filter({ hasText: name });

  // Hamburgers (tomorrow, no feedback) to the day after it, which has only a note.
  await cardIn(at(1), 'Hamburgers').dragTo(at(2));
  await expect(cardIn(at(2), 'Hamburgers')).toBeVisible();
  await expect(cardIn(at(1), 'Hamburgers')).toHaveCount(0);
  await page.reload();
  await expect(cardIn(at(2), 'Hamburgers')).toBeVisible();

  // While dragging tonight's rated soup, future days refuse it.
  const soup = cardIn(at(0), 'Black bean soup');
  await soup.hover();
  await page.mouse.down();
  await at(3).hover({ position: { x: 40, y: 30 } });
  await expect(at(3)).toHaveAttribute('data-drop', 'no');
  // Yesterday is not the future: it would take it.
  await expect(at(-1)).toHaveAttribute('data-drop', 'ok');
  // Headings stay put while dragging.
  await expect(at(0).locator('header')).toContainText(/\w{3}/);
  await expect(at(3).locator('header h2')).toHaveText(/^[A-Z][a-z]{2}$/);
  await page.screenshot({ path: testInfo.outputPath('dragging.png') });
  await page.mouse.up();

  // Dropping where it may not go leaves it in place.
  await soup.dragTo(at(3));
  await expect(cardIn(at(0), 'Black bean soup')).toBeVisible();
  await expect(cardIn(at(3), 'Black bean soup')).toHaveCount(0);
});

test('drag a dish to a new place in its day or between cards on another (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop',
    'Mouse dragging is desktop; phones press and hold (below).',
  );
  const today = await openPlan(page);
  const tomorrow = addDays(today, 1);
  const draggable = (date: string, name: string) =>
    day(page, date).locator('.plan-drag').filter({ hasText: name });
  const names = (date: string) => dishNames(page, date);
  const SOUP = 'Black bean soup with toasted cumin seed crema';
  const GALETTE = 'Burst tomato galette with corn and zucchini';
  const CHEESECAKE = 'New York cheesecake';

  // First added first: the soup, the galette under it, then the cheesecake.
  expect(await names(today)).toEqual([SOUP, GALETTE, CHEESECAKE]);

  // While dragging the cheesecake over the start of the soup, a line shows where it lands.
  const cheesecake = draggable(today, 'New York cheesecake');
  const soup = draggable(today, 'Black bean soup');
  await cheesecake.hover();
  await page.mouse.down();
  await soup.hover({ position: { x: 40, y: 4 } });
  await soup.hover({ position: { x: 40, y: 6 } });
  await expect(soup).toHaveAttribute('data-drop-mark', 'before');
  // Over the top of the galette, under the soup, it would land between the two.
  const galette = draggable(today, 'Burst tomato galette');
  await galette.hover({ position: { x: 20, y: 10 } });
  await galette.hover({ position: { x: 22, y: 12 } });
  await expect(galette).toHaveAttribute('data-drop-mark', 'before');
  await expect(soup).not.toHaveAttribute('data-drop-mark', /.*/);
  await soup.hover({ position: { x: 40, y: 4 } });
  await soup.hover({ position: { x: 40, y: 6 } });
  await expect(soup).toHaveAttribute('data-drop-mark', 'before');
  // Its own day is a reorder, not a move: not outlined, not dimmed.
  await expect(day(page, today)).not.toHaveAttribute('data-drop', /.*/);
  await page.screenshot({ path: testInfo.outputPath('reordering.png') });
  await page.mouse.up();

  // Drop it at the top of its day: reordered, even with feedback on the day.
  await cheesecake.dragTo(soup, { targetPosition: { x: 40, y: 4 } });
  await expect.poll(() => names(today)).toEqual([CHEESECAKE, SOUP, GALETTE]);
  await page.reload();
  await expect.poll(() => names(today)).toEqual([CHEESECAKE, SOUP, GALETTE]);

  // The galette (no feedback) onto the start of tomorrow's Hamburgers: it lands before them.
  await draggable(today, 'Burst tomato galette').dragTo(draggable(tomorrow, 'Hamburgers'), {
    targetPosition: { x: 40, y: 4 },
  });
  await expect.poll(() => names(tomorrow)).toEqual([GALETTE, 'Hamburgers']);
  await page.reload();
  await expect.poll(() => names(tomorrow)).toEqual([GALETTE, 'Hamburgers']);

  // The rating sheet follows the day's order.
  await page.goto(`/days/${today}/rate`);
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(CHEESECAKE);
});

test('in the narrowest desktop window a day’s dishes are one across, with no word broken (desktop)', async ({
  page,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'The phone keeps its list of dish cards.');
  await page.setViewportSize({ width: 900, height: 800 });
  const today = await openPlan(page);
  const SOUP = 'Black bean soup with toasted cumin seed crema';
  const GALETTE = 'Burst tomato galette with corn and zucchini';
  const CHEESECAKE = 'New York cheesecake';
  const tonight = day(page, today);
  const rows = tonight.getByRole('article');
  await expect(rows).toHaveCount(3);
  await expect(recipeBox(page).getByRole('listitem').first()).toBeVisible();

  // Words broken across two lines, in any dish name on the days.
  const brokenWords = () =>
    page.locator('[data-date] h3').evaluateAll((names) => {
      const broken: string[] = [];
      for (const h of names) {
        const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const word of (node.textContent ?? '').matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            if (range.getClientRects().length > 1) broken.push(word[0]);
          }
        }
      }
      return broken;
    });
  const boxesOf = () => rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));

  // One under another, each name with the card's width.
  const boxes = await boxesOf();
  expect(boxes[1]!.top).toBeGreaterThanOrEqual(boxes[0]!.bottom);
  expect(boxes[2]!.top).toBeGreaterThanOrEqual(boxes[1]!.bottom);
  expect(Math.round(boxes[1]!.left)).toBe(Math.round(boxes[0]!.left));
  expect(await brokenWords()).toEqual([]);
  // Today's Rate button is still at the end of the last row, before its menu.
  await expectRateBeforeLastMenu(rows);
  await page.screenshot({ path: testInfo.outputPath('one-across.png') });

  // A dragged dish lands by height here: over the top of the soup, even at
  // its far end, the line is above the soup and the cheesecake goes first.
  const draggable = (name: string) => tonight.locator('.plan-drag').filter({ hasText: name });
  const soup = draggable('Black bean soup');
  const far = Math.round(boxes[0]!.width * 0.75);
  await draggable(CHEESECAKE).hover();
  await page.mouse.down();
  await soup.hover({ position: { x: far, y: 4 } });
  await soup.hover({ position: { x: far, y: 6 } });
  await expect(soup).toHaveAttribute('data-drop-mark', 'before');
  await page.mouse.up();
  await draggable(CHEESECAKE).dragTo(soup, { targetPosition: { x: far, y: 4 } });
  await expect.poll(() => dishNames(page, today)).toEqual([CHEESECAKE, SOUP, GALETTE]);

  // A wider window keeps them one across.
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(recipeBox(page).getByRole('listitem').first()).toBeVisible();
  const wider = await boxesOf();
  expect(wider[1]!.top).toBeGreaterThanOrEqual(wider[0]!.bottom);
  expect(Math.round(wider[1]!.left)).toBe(Math.round(wider[0]!.left));
  expect(await brokenWords()).toEqual([]);
});

/**
 * A finger on the screen: touch events at a point, as a phone sends them.
 * Playwright's touchscreen only taps. Moves and the lift go to the element the
 * touch started on, as in a browser.
 */
async function touch(
  page: Page,
  type: 'touchstart' | 'touchmove' | 'touchend',
  x: number,
  y: number,
) {
  await page.evaluate(
    ({ type, x, y }) => {
      const w = window as unknown as { __touchTarget?: Element };
      if (type === 'touchstart') w.__touchTarget = document.elementFromPoint(x, y) ?? document.body;
      const target = w.__touchTarget!;
      const t = new Touch({ identifier: 1, target, clientX: x, clientY: y });
      const down = type === 'touchend' ? [] : [t];
      target.dispatchEvent(
        new TouchEvent(type, {
          touches: down,
          targetTouches: down,
          changedTouches: [t],
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    { type, x, y },
  );
}

/** Slide a held finger from one point to another in small steps. */
async function slide(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  for (let i = 1; i <= 8; i++) {
    await touch(
      page,
      'touchmove',
      from.x + ((to.x - from.x) * i) / 8,
      from.y + ((to.y - from.y) * i) / 8,
    );
  }
}

async function middleOf(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('press and hold to reorder and move dishes; Done leaves Reorder mode (phone)', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'The desktop drags with the mouse (above).');
  const today = await openPlan(page);
  const tomorrow = addDays(today, 1);
  const holdable = (date: string, name: string) =>
    day(page, date).locator('.plan-hold').filter({ hasText: name });
  const names = (date: string) => day(page, date).locator('[data-cook-id] h3').allTextContents();
  const reorderBar = page.getByRole('region', { name: 'Reordering' });
  const SOUP = 'Black bean soup with toasted cumin seed crema';
  const GALETTE = 'Burst tomato galette with corn and zucchini';
  const CHEESECAKE = 'New York cheesecake';
  expect(await names(today)).toEqual([SOUP, GALETTE, CHEESECAKE]);

  // A finger that moves before the hold ends is scrolling: nothing lifts.
  const g = await middleOf(holdable(today, 'Burst tomato galette'));
  await touch(page, 'touchstart', g.x, g.y);
  await touch(page, 'touchmove', g.x, g.y - 30);
  await page.waitForTimeout(700);
  await touch(page, 'touchend', g.x, g.y - 30);
  await expect(reorderBar).toHaveCount(0);

  // Hold the cheesecake: it lifts and the Plan enters Reorder mode. Drag it over the soup.
  const cheesecake = holdable(today, 'New York cheesecake');
  const soup = holdable(today, 'Black bean soup');
  const c = await middleOf(cheesecake);
  await touch(page, 'touchstart', c.x, c.y);
  await expect(cheesecake).toHaveAttribute('data-dragging', 'true');
  await expect(reorderBar).toBeVisible();
  const soupTop = (await soup.boundingBox())!.y + 8;
  await slide(page, c, { x: c.x, y: soupTop });
  await expect(soup).toHaveAttribute('data-drop-mark', 'before');
  // Its own day is a reorder: not outlined, not dimmed. The tabs are covered.
  await expect(day(page, today)).not.toHaveAttribute('data-drop', /.*/);
  await page.screenshot({ path: testInfo.outputPath('phone-reordering.png') });
  await touch(page, 'touchend', c.x, soupTop);
  await expect.poll(() => names(today)).toEqual([CHEESECAKE, SOUP, GALETTE]);

  // Still in Reorder mode: handles instead of menus, no "+" or Rate.
  await expect(reorderBar).toBeVisible();
  await expect(page.getByRole('button', { name: /^Actions for / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Add a dish to / })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Rate', exact: true })).toHaveCount(0);

  // A tap on a card opens nothing in Reorder mode.
  await page.getByRole('link', { name: CHEESECAKE }).click();
  await expect(page).toHaveURL(/\/$/);

  // The soup has a rating: every future day is dimmed and a drop there does nothing.
  await page.evaluate(() => window.scrollTo(0, 0));
  const soupHandle = page.getByRole('button', { name: `Move ${SOUP}` });
  const s = await middleOf(soupHandle);
  const burgers = holdable(tomorrow, 'Hamburgers');
  const burgersTop = (await burgers.boundingBox())!.y + 8;
  await touch(page, 'touchstart', s.x, s.y);
  await slide(page, s, { x: s.x - 60, y: burgersTop });
  await expect(day(page, tomorrow)).toHaveAttribute('data-drop', 'no');
  await touch(page, 'touchend', s.x - 60, burgersTop);
  await expect.poll(() => names(today)).toEqual([CHEESECAKE, SOUP, GALETTE]);

  // The galette's handle drags at once: onto the top of tomorrow's Hamburgers.
  const h = await middleOf(page.getByRole('button', { name: `Move ${GALETTE}` }));
  const top = (await burgers.boundingBox())!.y + 8;
  await touch(page, 'touchstart', h.x, h.y);
  await slide(page, h, { x: h.x - 60, y: top });
  await expect(burgers).toHaveAttribute('data-drop-mark', 'before');
  await expect(day(page, tomorrow)).toHaveAttribute('data-drop-over', 'true');
  await touch(page, 'touchend', h.x - 60, top);
  await expect.poll(() => names(tomorrow)).toEqual([GALETTE, 'Hamburgers']);
  await expect.poll(() => names(today)).toEqual([CHEESECAKE, SOUP]);

  // Done leaves Reorder mode: the menus, "+" and tabs come back.
  await reorderBar.getByRole('button', { name: 'Done' }).click();
  await expect(reorderBar).toHaveCount(0);
  await expect(page.getByRole('button', { name: `Actions for ${CHEESECAKE}` })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' }).last()).toBeVisible();

  // Saved (the fake Api reseeds on every load, so only against the real server).
  if (process.env.E2E_API !== 'fake') {
    await page.reload();
    await expect.poll(() => names(today)).toEqual([CHEESECAKE, SOUP]);
    await expect.poll(() => names(tomorrow)).toEqual([GALETTE, 'Hamburgers']);
  }
});

test('the + in a day header opens a search dialog without moving the days', async ({
  page,
}, testInfo) => {
  test.skip(isDesktop(testInfo), 'On desktop "+" picks the day for the recipe box (above).');
  const today = await openPlan(page);
  const panel = day(page, today);
  const plus = panel.getByRole('button', { name: /^Add a dish to / });
  // It sits in the day's header, not under the dishes.
  await expect(
    panel.locator('header').getByRole('button', { name: /^Add a dish to / }),
  ).toBeVisible();
  const before = await page
    .locator('[data-date]')
    .evaluateAll((els) => els.map((el) => JSON.stringify(el.getBoundingClientRect())));

  await plus.click();
  const dialog = addDialog(page);
  await expect(dialog.getByRole('heading', { name: /^Add a dish to / })).toBeVisible();
  const field = dialog.getByRole('combobox');
  await expect(field).toBeFocused();
  await expect(dialog).toContainText('On this day: Black bean soup');

  // The field stays put as results come in, and the days behind do not move.
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const top = (await field.boundingBox())!.y;
  await field.fill('e');
  await expect(dialog.getByRole('option').first()).toBeVisible();
  expect((await field.boundingBox())!.y).toBe(top);
  const after = await page
    .locator('[data-date]')
    .evaluateAll((els) => els.map((el) => JSON.stringify(el.getBoundingClientRect())));
  expect(after).toEqual(before);
  await page.screenshot({ path: testInfo.outputPath('add-open.png') });

  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(plus).toBeVisible();
});

test('a night that is not cooking: a day note, set, edited and removed', async ({
  page,
}, testInfo) => {
  const today = await openPlan(page);
  // The fixtures' upcoming night out.
  await expect(day(page, addDays(today, 2))).toContainText('Out: Thai place');

  const date = addDays(today, 5);
  const panel = day(page, date);
  await startAdding(page, testInfo, date);
  // The phone's dialog; on desktop the same row is in the recipe box.
  const dialog = adder(page, testInfo);
  await dialog.getByRole('button', { name: 'Leftovers' }).click();
  await expect(dialog.getByRole('button', { name: 'Remove' })).toBeVisible();
  await expect(dialog).toContainText('On this day: Leftovers');
  await dialog.getByRole('button', { name: 'Done' }).click();

  // On the day as a line of its own: not a dish card, no Rate, no stars.
  await expect(panel).toContainText('Leftovers');
  await expect(panel.getByRole('article')).toHaveCount(0);

  // Edit from the note's menu opens the dialog (on desktop, picks the day) with
  // the note field ready.
  await panel.getByRole('button', { name: /^Actions for the note on / }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  if (isDesktop(testInfo)) await expect(panel).toHaveAttribute('data-picked', 'true');
  const field = dialog.getByLabel(/^Note for /);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('Leftovers');
  await field.fill('Out: pizza');
  await field.press('Enter');
  await expect(dialog).toContainText('On this day: Out: pizza');
  await page.keyboard.press('Escape');
  if (isDesktop(testInfo)) await expect(page.locator('[data-picked]')).toHaveCount(0);
  await expect(panel).toContainText('Out: pizza');

  // Remove needs no confirmation.
  await panel.getByRole('button', { name: /^Actions for the note on / }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(panel).not.toContainText('Out: pizza');

  // A note is never a dish.
  await page.goto('/dishes');
  await expect(page.getByText('Out: pizza')).toHaveCount(0);
});

test('a quick pick saves at once, then takes an optional detail', async ({ page }, testInfo) => {
  const today = await openPlan(page);
  const date = addDays(today, 5);
  const panel = day(page, date);

  await startAdding(page, testInfo, date);
  const dialog = adder(page, testInfo);
  await dialog.getByRole('button', { name: 'Dining out' }).click();
  // Saved already; the detail is offered, focused, and can be left empty.
  await expect(dialog).toContainText('On this day: Dining out');
  const where = dialog.getByLabel('Where? (optional)');
  await expect(where).toBeFocused();
  await where.fill('Thai place');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toContainText('On this day: Dining out: Thai place');
  await expect(where).toBeHidden();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(panel).toContainText('Dining out: Thai place');

  // Removed and picked again, the detail is skipped: the note stays as picked.
  await startAdding(page, testInfo, date);
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await dialog.getByRole('button', { name: 'Leftovers' }).click();
  await expect(dialog.getByLabel('Leftovers of what? (optional)')).toBeFocused();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(panel).toContainText('Leftovers');
  await expect(panel).not.toContainText('Leftovers:');
});

test('move a day note with its menu; a day that has a note refuses it', async ({ page }) => {
  const today = await openPlan(page);
  const from = addDays(today, 2); // the fixtures' "Out: Thai place"
  const burgers = addDays(today, 1);

  const openMove = async () => {
    await day(page, from)
      .getByRole('button', { name: /^Actions for the note on / })
      .click();
    await page.getByRole('menuitem', { name: 'Move to another day' }).click();
    return page.getByRole('dialog', { name: 'Move “Out: Thai place”' });
  };

  // Onto the fixtures' "Leftovers" day: refused, nothing changes.
  let dialog = await openMove();
  await dialog.getByLabel(/^From /).fill(addDays(today, -2));
  await dialog.getByRole('button', { name: 'Move' }).click();
  await expect(dialog).toContainText('That day already has a note.');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(day(page, from)).toContainText('Out: Thai place');

  // Onto a day with a dish: the note goes first, above the dish.
  dialog = await openMove();
  await dialog.getByLabel(/^From /).fill(burgers);
  await dialog.getByRole('button', { name: 'Move' }).click();
  await expect(dialog).toBeHidden();
  await expect(day(page, from)).not.toContainText('Out: Thai place');
  // First in the day; on desktop the day's meal card follows it.
  const items = day(page, burgers).locator('.cp-day__body > *');
  await expect(items.first()).toContainText('Out: Thai place');
  await expect(items.last()).toContainText('Hamburgers');
  await expect(day(page, burgers).getByRole('article')).toHaveCount(1);
});

test('drag a day note to another day (desktop)', async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop',
    'Mouse dragging is desktop; phones press and hold (below).',
  );
  const today = await openPlan(page);
  const note = (date: string) => day(page, date).locator('.plan-drag').filter({ hasText: 'Out:' });

  // Give a later day a note of its own first.
  await pickDay(page, addDays(today, 3));
  await recipeBox(page).getByRole('button', { name: 'Dining out' }).click();
  await recipeBox(page).getByRole('button', { name: 'Done' }).click();

  // While dragging, the day that already has a note is dimmed and refuses it.
  const thai = note(addDays(today, 2));
  await thai.hover();
  await page.mouse.down();
  await day(page, addDays(today, 3)).hover({ position: { x: 40, y: 30 } });
  await expect(day(page, addDays(today, 3))).toHaveAttribute('data-drop', 'no');
  await expect(day(page, addDays(today, 4))).toHaveAttribute('data-drop', 'ok');
  await page.mouse.up();
  await thai.dragTo(day(page, addDays(today, 3)));
  await expect(note(addDays(today, 2))).toHaveCount(1);
  await expect(day(page, addDays(today, 3))).toContainText('Dining out');

  // A free day takes it.
  await thai.dragTo(day(page, addDays(today, 4)));
  await expect(note(addDays(today, 4))).toContainText('Out: Thai place');
  await expect(note(addDays(today, 2))).toHaveCount(0);
  // Kept on the server; the fake starts again from the fixtures on every load.
  if (process.env.E2E_API !== 'fake') {
    await page.reload();
    await expect(day(page, addDays(today, 4))).toContainText('Out: Thai place');
  }
});

test('the dish page’s Schedule list shows a day’s note', async ({ page }) => {
  await openPlan(page);
  await page.goto('/dishes/d-burgers');
  await page.getByRole('button', { name: 'Schedule' }).click();
  const tue = page.getByRole('dialog').getByRole('button', { name: /Out: Thai place/ });
  await expect(tue).toBeVisible();
  await expect(tue).toBeEnabled();
});

/**
 * Today's Rate button is in the last dish's row, after its name and before its
 * menu, so the menu stays in line with the others (design 6.1).
 */
async function expectRateBeforeLastMenu(rows: Locator) {
  const last = rows.last();
  const row = (await last.boundingBox())!;
  const name = (await last.getByRole('heading').boundingBox())!;
  const rate = (await last.getByRole('link', { name: 'Rate', exact: true }).boundingBox())!;
  const menu = (await last.getByRole('button', { name: /^Actions for / }).boundingBox())!;
  expect(rate.x).toBeGreaterThanOrEqual(name.x + name.width);
  expect(rate.x + rate.width).toBeLessThanOrEqual(menu.x);
  expect(rate.y).toBeGreaterThanOrEqual(row.y - 1);
  expect(rate.y + rate.height).toBeLessThanOrEqual(row.y + row.height + 1);
}
