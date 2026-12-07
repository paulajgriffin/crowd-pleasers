/**
 * Cooking from the dish page (design 6.5 and 6.12), at phone and desktop
 * sizes. On the fixtures tonight has three dishes: Black bean soup (a full
 * recipe, cook c-15, already rated by Theo), the galette (no recipe, a link)
 * and the cheesecake (no recipe, notes). Classic risotto, cooked twice, is
 * planned four days on (c-20); Miso salmon has a recipe and is not planned;
 * Grilled chicken thighs is free text.
 */
import { expect, test, type Page, type TestInfo } from './fixtures';

const SOUP = 'Black bean soup with toasted cumin seed crema';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
});

const isDesktop = (testInfo: TestInfo) => testInfo.project.name === 'desktop';

/** The Plan, and today's date on it. */
async function openPlan(page: Page): Promise<string> {
  await page.goto('/');
  const todayPanel = page.locator('[data-state="today"]');
  await expect(todayPanel).toBeVisible();
  return (await todayPanel.getAttribute('data-date'))!;
}

/** Tonight's soup, at its cook. */
async function openSoup(page: Page) {
  await page.goto('/dishes/d-soup?cook=c-15');
  await expect(page.getByRole('heading', { name: SOUP, level: 1 })).toBeVisible();
}

const amount = (page: Page, dish: string) => page.getByRole('group', { name: `${dish} amount` });
const ingredientList = (page: Page, dish: string) =>
  page.getByRole('list', { name: `Ingredients for ${dish}` });
const keepScreenOn = (page: Page) => page.getByRole('button', { name: 'Keep screen on' });

async function look(page: Page, testInfo: TestInfo, name: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
  await page.screenshot({ path: testInfo.outputPath(`${name}-full.png`), fullPage: true });
}

test('the dish page is set out to cook from: the multiple on the yield line, the whole list, the steps', async ({
  page,
}, testInfo) => {
  await openSoup(page);
  // The browser tab is named for the dish, so a row of tabs reads as the dinner.
  await expect(page).toHaveTitle(SOUP);

  // The multiple is on the yield line; the Recipe heading has no controls.
  await expect(amount(page, SOUP).getByRole('status')).toHaveText('×1');
  const yieldLine = page.locator('.cp-recipe-yield');
  await expect(yieldLine).toContainText('Serves 6');
  await expect(yieldLine.getByRole('group', { name: `${SOUP} amount` })).toBeVisible();

  // At ×1 everything is exactly as the recipe is written, the amounts in bold.
  await expect(ingredientList(page, SOUP).getByRole('listitem')).toHaveText([
    '1 pound dried black beans',
    '2 tablespoons olive oil',
    '1 large onion, chopped',
    '1 teaspoon cumin seeds',
    '1/2 cup sour cream',
  ]);
  await expect(ingredientList(page, SOUP).locator('strong').first()).toHaveText('1 pound');
  await expect(page.getByRole('note', { name: 'About these amounts' })).toHaveCount(0);
  await expect(page.getByText('Soak the beans overnight and drain.')).toBeVisible();
  // No step shows its amounts, and there is no switch for it.
  await expect(page.getByRole('button', { name: 'Amounts in steps' })).toHaveCount(0);
  await expect(page.getByRole('list', { name: /^Amounts for step/ })).toHaveCount(0);

  // Nothing on the page is for the day's other dishes, and there is no Cook button.
  await expect(page.getByRole('navigation', { name: "Tonight's dishes" })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Cook', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cook', exact: true })).toHaveCount(0);

  // Tonight's cook has Theo's rating, so it comes first, in full.
  const thisCook = page.getByRole('group', { name: 'This cook' });
  await expect(thisCook).toContainText(/^Tonight · /);
  await expect(thisCook).toContainText('Theo');
  await look(page, testInfo, 'dish-cook');
});

test('doubling a dish changes its list, its yield and its Groceries multiplier', async ({
  page,
}, testInfo) => {
  await openSoup(page);
  const more = amount(page, SOUP).getByRole('button', { name: 'More' });
  await more.click();
  await expect(amount(page, SOUP).getByRole('status')).toHaveText('×1½');
  await more.click();
  await expect(amount(page, SOUP).getByRole('status')).toHaveText('×2');

  await expect(page.locator('.cp-recipe-yield')).toContainText('Serves 12');
  await expect(page.getByRole('note', { name: 'About these amounts' })).toContainText(
    'Amounts are doubled.',
  );
  await expect(ingredientList(page, SOUP).getByRole('listitem')).toHaveText([
    '2 pounds dried black beans',
    '4 tablespoons olive oil',
    '2 large onion, chopped',
    '2 teaspoons cumin seeds',
    '1 cup sour cream',
  ]);
  await look(page, testInfo, 'dish-cook-doubled');

  // The Groceries list has the same multiplier, and its amounts follow.
  await page.goto('/groceries');
  await expect(page.getByRole('heading', { name: /to buy$/ })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /^2 lb dried black beans/ })).toBeVisible();
  if (!isDesktop(testInfo)) await page.getByRole('button', { name: /^Shopping for/ }).click();
  await expect(amount(page, SOUP).getByRole('status')).toHaveText('×2');

  // And the other way round: changed on the list, it is changed on the dish page.
  await amount(page, SOUP).getByRole('button', { name: 'Less' }).click();
  await expect(amount(page, SOUP).getByRole('status')).toHaveText('×1½');
  await openSoup(page);
  await expect(amount(page, SOUP).getByRole('status')).toHaveText('×1½');
  await expect(ingredientList(page, SOUP).getByRole('listitem').nth(1)).toHaveText(
    '3 tablespoons olive oil',
  );

  // A dish the list has on Skip cooks at ×1, and stepping it here takes it off Skip.
  await page.goto('/groceries');
  if (!isDesktop(testInfo)) await page.getByRole('button', { name: /^Shopping for/ }).click();
  const less = amount(page, SOUP).getByRole('button', { name: 'Less' });
  await less.click();
  await less.click();
  await less.click();
  await expect(amount(page, SOUP).getByRole('status')).toHaveText('Skip');
  await openSoup(page);
  await expect(amount(page, SOUP).getByRole('status')).toHaveText('×1');
  await amount(page, SOUP).getByRole('button', { name: 'Less' }).click();
  await expect(amount(page, SOUP).getByRole('status')).toHaveText('×½');
  await page.goto('/groceries');
  if (!isDesktop(testInfo)) await page.getByRole('button', { name: /^Shopping for/ }).click();
  await expect(amount(page, SOUP).getByRole('status')).toHaveText('×½');
});

test('a dish not opened from a cook has a multiple only while the page is open', async ({
  page,
}) => {
  await page.goto('/dishes/d-salmon');
  await expect(page.getByRole('heading', { name: 'Miso salmon', level: 1 })).toBeVisible();
  const more = amount(page, 'Miso salmon').getByRole('button', { name: 'More' });
  await more.click();
  await more.click();
  await expect(page.locator('.cp-recipe-yield')).toContainText('Serves 8');
  await expect(ingredientList(page, 'Miso salmon').getByRole('listitem').first()).toHaveText(
    '8 salmon fillets',
  );

  await page.reload();
  await expect(amount(page, 'Miso salmon').getByRole('status')).toHaveText('×1');
  await expect(page.locator('.cp-recipe-yield')).toContainText('Serves 4');
});

test('a recipe with no yield line has "Amounts" where the yield would be', async ({
  page,
}, testInfo) => {
  await page.goto('/dishes/d-salmon/edit');
  const recipe = page.getByRole('textbox', { name: 'Recipe' });
  await expect(recipe).toHaveValue(/^Serves 4/);
  await recipe.fill(
    'Ingredients\n- 4 salmon fillets\n- 3 tablespoons white miso\n\nSteps\n1. Whisk the miso.\n2. Roast the salmon.',
  );
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/dishes\/d-salmon$/);

  // The multiple is in the same spot as on a recipe with a yield.
  const yieldLine = page.locator('.cp-recipe-yield');
  await expect(yieldLine).toContainText('Amounts');
  await yieldLine.getByRole('button', { name: 'More' }).click();
  await yieldLine.getByRole('button', { name: 'More' }).click();
  await expect(yieldLine.getByRole('status')).toHaveText('×2');
  await expect(ingredientList(page, 'Miso salmon').getByRole('listitem')).toHaveText([
    '8 salmon fillets',
    '6 tablespoons white miso',
  ]);
  await look(page, testInfo, 'dish-cook-no-yield');
});

test('a free-text recipe is shown as written, with no multiple', async ({ page }, testInfo) => {
  await page.goto('/dishes/d-chicken');
  await expect(page.getByText(/^Marinate 2 lb boneless thighs in olive oil/)).toBeVisible();
  await expect(page.getByText(/Grill over medium-high, 5–6 minutes a side\.$/)).toBeVisible();
  await expect(page.getByRole('group', { name: /amount$/ })).toHaveCount(0);
  await expect(page.locator('.cp-recipe-yield')).toHaveCount(0);
  await look(page, testInfo, 'dish-cook-free-text');
});

test('Last time comes before a cook with nothing to read yet, which is one line under it', async ({
  page,
}, testInfo) => {
  // Risotto: cooked twice, planned again in four days.
  await page.goto('/dishes/d-risotto?cook=c-20');
  await expect(page.getByRole('heading', { name: 'Classic risotto', level: 1 })).toBeVisible();
  const last = page.getByRole('group', { name: 'Last time' });
  const thisCook = page.getByRole('group', { name: 'This cook' });
  await expect(last).toContainText('Used homemade stock');
  await expect(last.getByRole('link', { name: 'Edit ratings' })).toBeVisible();
  await expect(thisCook).toContainText('Planned');
  await expect(thisCook.getByRole('link', { name: /Rate|Edit ratings/ })).toHaveCount(0);
  const [lastBox, thisBox] = [await last.boundingBox(), await thisCook.boundingBox()];
  expect(lastBox!.y).toBeLessThan(thisBox!.y);

  // The cook before that is under Earlier, not repeated.
  const earlier = page.getByRole('list', { name: 'Earlier' });
  await expect(earlier.locator(':scope > li')).toHaveCount(1);
  await expect(earlier.locator(':scope > li')).toContainText('Needed more salt');
  await expect(earlier).not.toContainText('Used homemade stock');
  await look(page, testInfo, 'dish-cook-last-time');

  // A dish planned for the first time says so.
  await page.goto('/dishes/d-cheesecake?cook=c-17');
  await expect(page.getByText('First time making this.')).toBeVisible();
  const line = page.getByRole('group', { name: 'This cook' });
  await expect(line).toContainText('No feedback yet');
  await expect(line.getByRole('link', { name: 'Rate' })).toBeVisible();
});

test('Cook on today opens each dish with a recipe in its own tab; a phone has no Cook', async ({
  page,
  context,
}, testInfo) => {
  const today = await openPlan(page);
  const todayPanel = page.locator('[data-state="today"]');
  const cook = todayPanel.getByRole('button', { name: 'Cook', exact: true });
  if (!isDesktop(testInfo)) {
    // A dish is opened by tapping it, and the Plan tab leads back to the others.
    await expect(todayPanel.getByRole('link', { name: 'Rate' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cook', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Cook', exact: true })).toHaveCount(0);
    return;
  }
  // Tonight only the soup has a recipe: put the salmon, which has one too, on today.
  await todayPanel.getByRole('button', { name: /^Add a dish to / }).click();
  const box = page.getByRole('complementary', { name: /^Adding to / });
  await box.getByRole('searchbox').fill('Miso');
  await box.getByRole('button', { name: 'Add Miso salmon' }).click();
  await expect(todayPanel.getByRole('article')).toHaveCount(4);
  await box.getByRole('button', { name: 'Done' }).click();

  // No other day has a Cook button.
  await expect(page.getByRole('button', { name: 'Cook', exact: true })).toHaveCount(1);

  const opened: Page[] = [];
  context.on('page', (p) => opened.push(p));
  await cook.click();
  await expect.poll(() => opened.length).toBe(2);
  await Promise.all(opened.map((p) => p.waitForURL(/\/dishes\/d-/)));
  // The day's order: the soup, then the salmon; neither the galette nor the cheesecake.
  expect(opened.map((p) => new URL(p.url()).pathname)).toEqual([
    '/dishes/d-soup',
    '/dishes/d-salmon',
  ]);
  expect(new URL(opened[0]!.url()).searchParams.get('cook')).toBe('c-15');
  await expect(opened[0]!).toHaveTitle(SOUP);
  await expect(opened[1]!).toHaveTitle('Miso salmon');
  // The Plan stays open in its own tab, with nothing to say.
  await expect(page.locator('[data-state="today"]')).toHaveAttribute('data-date', today);
  await expect(page.getByText(/^Your browser opened/)).toHaveCount(0);

  // Pressing Cook again opens only what has been closed.
  await cook.click();
  await page.waitForTimeout(500);
  expect(opened.length).toBe(2);
  await opened[1]!.close();
  await cook.click();
  await expect.poll(() => opened.length).toBe(3);
  await opened[2]!.waitForURL(/\/dishes\/d-salmon\?cook=/);
});

test('when the browser blocks the other tabs, the Plan says how to open them', async ({
  page,
  context,
}, testInfo) => {
  test.skip(!isDesktop(testInfo), 'Cook is on the desktop Plan only.');
  // A browser that has not been told to allow pop-ups: one tab for a press.
  await page.addInitScript(() => {
    const open = window.open.bind(window);
    let pressed = 0;
    window.open = (...args: Parameters<typeof window.open>) => {
      pressed += 1;
      return pressed === 1 ? open(...args) : null;
    };
  });
  await openPlan(page);
  const todayPanel = page.locator('[data-state="today"]');
  await todayPanel.getByRole('button', { name: /^Add a dish to / }).click();
  const box = page.getByRole('complementary', { name: /^Adding to / });
  await box.getByRole('searchbox').fill('Miso');
  await box.getByRole('button', { name: 'Add Miso salmon' }).click();
  await expect(todayPanel.getByRole('article')).toHaveCount(4);

  const tab = context.waitForEvent('page');
  await todayPanel.getByRole('button', { name: 'Cook', exact: true }).click();
  await (await tab).waitForURL(/\/dishes\/d-soup\?cook=c-15$/);
  await expect(page.getByRole('status').filter({ hasText: 'Your browser opened' })).toHaveText(
    'Your browser opened 1 of 2 dishes. Allow pop-ups for this site, then press Cook again, to open the rest.',
  );
  await page.screenshot({ path: testInfo.outputPath('plan-cook-blocked.png') });
});

test('the cooking view’s old addresses lead to the dish page', async ({ page }) => {
  const today = await openPlan(page);
  // A day: its first dish with a recipe, at that day's cook.
  await page.goto(`/days/${today}/cook`);
  await expect(page).toHaveURL(/\/dishes\/d-soup\?cook=c-15$/);
  await expect(page.getByRole('heading', { name: SOUP, level: 1 })).toBeVisible();
  // A dish on its own: its page.
  await page.goto('/dishes/d-salmon/cook');
  await expect(page).toHaveURL(/\/dishes\/d-salmon$/);
  // A day with nothing to cook from: the Plan.
  await page.goto('/days/2031-03-03/cook');
  await expect(page.locator('[data-state="today"]')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
});

test('a dish opened from a cook reopens where it was left', async ({ page }, testInfo) => {
  test.skip(isDesktop(testInfo), 'The soup fits a desktop window without scrolling.');
  await openSoup(page);
  // Down to the steps, and a moment for the place to be kept.
  const step = page.getByText('Simmer until tender, about 2 hours, then blend half.');
  const left = await step.evaluate((el) => {
    window.scrollTo(0, Math.round(el.getBoundingClientRect().top + window.scrollY - 120));
    return window.scrollY;
  });
  expect(left).toBeGreaterThan(200);
  await page.waitForTimeout(500);

  // To another dish by way of the Plan tab, and back.
  await page
    .getByRole('navigation', { name: 'Main' })
    .last()
    .getByRole('link', { name: 'Plan' })
    .click();
  await page
    .locator('[data-state="today"]')
    .getByRole('link', { name: /^New York cheesecake/ })
    .click();
  await expect(page.getByRole('heading', { name: 'New York cheesecake', level: 1 })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Main' })
    .last()
    .getByRole('link', { name: 'Plan' })
    .click();
  await page
    .locator('[data-state="today"]')
    .getByRole('link', { name: new RegExp(`^${SOUP}`) })
    .click();
  await expect(page.getByRole('heading', { name: SOUP, level: 1 })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(left);

  // A page not opened from a cook opens at its top.
  await page.goto('/dishes/d-soup');
  await expect(page.getByRole('heading', { name: SOUP, level: 1 })).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

/**
 * A stand-in for the browser's Screen Wake Lock, which records what is asked
 * of it. `refuse` makes every request fail, as a browser may on a low battery.
 */
async function fakeWakeLock(page: Page, { refuse = false } = {}) {
  await page.addInitScript((refused) => {
    const log = { asked: [] as string[], locks: [] as { released: boolean }[] };
    Object.assign(window, { __wakeLock: log });
    const wakeLock = {
      request: async (type: string) => {
        log.asked.push(type);
        if (refused) throw new DOMException('Refused', 'NotAllowedError');
        const lock = Object.assign(new EventTarget(), {
          released: false,
          type,
          release: async () => {
            if (lock.released) return;
            lock.released = true;
            lock.dispatchEvent(new Event('release'));
          },
        });
        log.locks.push(lock);
        return lock;
      },
    };
    Object.defineProperty(Navigator.prototype, 'wakeLock', {
      configurable: true,
      get: () => wakeLock,
    });
  }, refuse);
}

interface WakeLockLog {
  asked: string[];
  locks: { released: boolean; release: () => Promise<void> }[];
}
const wakeLockLog = (page: Page) =>
  page.evaluate(() => {
    const log = (window as unknown as { __wakeLock: WakeLockLog }).__wakeLock;
    return { asked: log.asked.length, held: log.locks.filter((l) => !l.released).length };
  });

test('Keep screen on is a switch that starts off, and is one choice for every dish page', async ({
  page,
}, testInfo) => {
  await fakeWakeLock(page);
  await openSoup(page);
  // It starts off: looking a dish over does not keep the screen lit.
  await expect(keepScreenOn(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await wakeLockLog(page)).toEqual({ asked: 0, held: 0 });

  await keepScreenOn(page).click();
  await expect(keepScreenOn(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await wakeLockLog(page)).held).toBe(1);
  await page.screenshot({ path: testInfo.outputPath('dish-cook-screen-on.png') });

  // The browser drops the lock when the page is hidden; coming back asks again.
  await page.evaluate(async () => {
    const log = (window as unknown as { __wakeLock: WakeLockLog }).__wakeLock;
    for (const lock of log.locks) await lock.release();
  });
  expect((await wakeLockLog(page)).held).toBe(0);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(async () => (await wakeLockLog(page)).held).toBe(1);

  // Another dish's page has it on already: one press covers the dinner.
  await page.goto('/dishes/d-salmon');
  await expect(keepScreenOn(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await wakeLockLog(page)).held).toBe(1);

  // Pressed again, the screen sleeps as usual.
  await keepScreenOn(page).click();
  await expect(keepScreenOn(page)).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await wakeLockLog(page)).held).toBe(0);

  // A dish with no recipe has nothing to keep the screen on for.
  await page.goto('/dishes/d-galette');
  await expect(
    page.getByRole('heading', { name: /^Burst tomato galette/, level: 1 }),
  ).toBeVisible();
  await expect(keepScreenOn(page)).toHaveCount(0);
});

test('Keep screen on is off again the next day', async ({ page }) => {
  await fakeWakeLock(page);
  // Pressed on some earlier day.
  await page.addInitScript(() =>
    localStorage.setItem('crowd-pleasers.keep-screen-on', '2020-01-01'),
  );
  await openSoup(page);
  await expect(keepScreenOn(page)).toHaveAttribute('aria-pressed', 'false');
  expect((await wakeLockLog(page)).asked).toBe(0);
});

test('where the browser refuses, the switch goes back to off; where it cannot, there is none', async ({
  page,
}) => {
  await fakeWakeLock(page, { refuse: true });
  await openSoup(page);
  await keepScreenOn(page).click();
  await expect.poll(async () => (await wakeLockLog(page)).asked).toBeGreaterThan(0);
  await expect(keepScreenOn(page)).toHaveAttribute('aria-pressed', 'false');

  // A browser without the wake lock (a phone on the home network, not secure).
  await page.addInitScript(() => {
    delete (Navigator.prototype as unknown as { wakeLock?: unknown }).wakeLock;
  });
  await openSoup(page);
  await expect(page.getByText('Serves 6')).toBeVisible();
  await expect(keepScreenOn(page)).toHaveCount(0);
});
