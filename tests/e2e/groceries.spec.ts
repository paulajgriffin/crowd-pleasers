/**
 * Groceries (design 6.11): pick days, scale dishes, tick off what to buy. On
 * the fixtures the coming week has three dishes with ingredient lists that
 * share foods (Black bean soup today and Hamburgers tomorrow both use onion
 * and olive oil; Classic risotto in four days), dishes without a list
 * (the galette, the cheesecake, Ravioli, the free-text chicken) and a night
 * out ("Out: Thai place", in two days).
 */
import { expect, test, type Locator, type Page, type TestInfo } from './fixtures';

const SOUP = 'Black bean soup with toasted cumin seed crema';

async function start(page: Page) {
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.goto('/groceries');
  await expect(page.getByRole('heading', { name: 'Groceries', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: /to buy$/ })).toBeVisible();
}

/** On a phone the days and dishes are folded under one line: open it. */
async function openChoices(page: Page, testInfo: TestInfo) {
  if (testInfo.project.name === 'desktop') return;
  const fold = page.getByRole('button', { name: /^Shopping for/ });
  if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
}

const line = (page: Page, text: string | RegExp) => page.getByRole('checkbox', { name: text });
const section = (page: Page, title: string) => page.getByRole('list', { name: title, exact: true });

async function look(page: Page, testInfo: TestInfo, name: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true });
}

test('the coming week by shop section, like foods added up, each naming its dishes', async ({
  page,
}, testInfo) => {
  await start(page);
  await expect(page.getByRole('link', { name: 'Groceries' }).first()).toHaveAttribute(
    'aria-current',
    'page',
  );

  // Onion from the soup and the burgers is one line; olive oil adds up (2 + 1 tbsp).
  await expect(line(page, /^2 onions/)).toBeVisible();
  // Each dish with how much it needs.
  await expect(line(page, /^2 onions/)).toContainText(`${SOUP} (1) · Hamburgers (1)`);
  await expect(line(page, /^3 tbsp olive oil/)).toContainText(
    `${SOUP} (2 tbsp) · Hamburgers (1 tbsp)`,
  );
  await expect(line(page, /^3 tbsp olive oil/)).toBeVisible();
  await expect(section(page, 'Produce')).toContainText('1 shallot');
  await expect(section(page, 'Meat and seafood')).toContainText('1½ lb ground beef');
  await expect(section(page, 'Pantry')).toContainText('6 cups chicken stock');
  const shopSections = [
    'Produce',
    'Meat and seafood',
    'Dairy and eggs',
    'Bakery',
    'Pantry',
    'Spices and seasonings',
    'Frozen',
    'Drinks',
    'Other',
  ];
  const headings = await page.getByRole('main').getByRole('heading', { level: 3 }).allInnerTexts();
  expect(
    headings
      .map((h) => h.trim())
      .filter((h) => shopSections.some((s) => s.toUpperCase() === h.toUpperCase())),
  ).toEqual([
    'PRODUCE',
    'MEAT AND SEAFOOD',
    'DAIRY AND EGGS',
    'BAKERY',
    'PANTRY',
    'SPICES AND SEASONINGS',
    'DRINKS',
  ]);
  await expect(page.getByRole('heading', { name: '17 to buy' })).toBeVisible();
  await look(page, testInfo, 'groceries');

  // The dishes under their days, with the night out and the dishes without a list.
  await openChoices(page, testInfo);
  const nightOut = page.getByRole('list', { name: /^Dishes on / }).nth(2);
  await expect(nightOut).toContainText('No dishes');
  await expect(nightOut.locator('..')).toContainText('Out: Thai place');
  await expect(page.getByRole('list', { name: /^Dishes on / }).first()).toContainText(
    'No ingredient list · Recipe on smittenkitchen.com',
  );
  await look(page, testInfo, 'groceries-choices');
});

test('a multiplier scales its dish, Skip leaves it off, and the choice is kept', async ({
  page,
}, testInfo) => {
  await start(page);
  await openChoices(page, testInfo);
  const soup = page.getByRole('group', { name: `${SOUP} amount` });
  await expect(soup).toContainText('×1');

  await soup.getByRole('button', { name: 'More' }).click();
  await soup.getByRole('button', { name: 'More' }).click();
  await expect(soup).toContainText('×2');
  // 1 onion ×2 from the soup and 1 from the burgers; the sour cream doubles.
  await expect(line(page, /^3 onions/)).toContainText(`${SOUP} (2) · Hamburgers (1)`);
  await expect(line(page, /^1 cup sour cream/)).toContainText(`${SOUP} (1 cup)`);

  await page.reload();
  await openChoices(page, testInfo);
  await expect(page.getByRole('group', { name: `${SOUP} amount` })).toContainText('×2');
  await expect(line(page, /^3 onions/)).toBeVisible();

  // Down to Skip: the soup's dried beans leave the list, and the onion is the burgers' alone.
  const less = page
    .getByRole('group', { name: `${SOUP} amount` })
    .getByRole('button', { name: 'Less' });
  for (let i = 0; i < 4; i++) await less.click();
  await expect(page.getByRole('group', { name: `${SOUP} amount` })).toContainText('Skip');
  await expect(less).toBeDisabled();
  await expect(line(page, /dried black beans/)).toHaveCount(0);
  await expect(line(page, /^1 onion\b/)).toContainText('Hamburgers');
  await expect(line(page, /^1 onion\b/)).not.toContainText(SOUP);
});

test('only the chosen days count', async ({ page }, testInfo) => {
  await start(page);
  await openChoices(page, testInfo);
  const days = page.getByRole('group', { name: 'Days' });
  // The coming week is chosen at first.
  await expect(days.getByRole('button', { pressed: true })).toHaveCount(7);

  // Today off: the soup's lines go, the burgers' stay.
  await days.getByRole('button').first().click();
  await expect(line(page, /dried black beans/)).toHaveCount(0);
  await expect(line(page, /^1 onion\b/)).toBeVisible();

  // Every day off.
  const pressed = days.getByRole('button', { pressed: true });
  while ((await pressed.count()) > 0) await pressed.first().click();
  await expect(page.getByText('Choose the days you are shopping for')).toBeVisible();
});

test('ticking a line strikes it through and keeps it; a changed amount unticks it', async ({
  page,
}, testInfo) => {
  await start(page);
  await line(page, /^1 shallot/).click();
  await expect(line(page, /^1 shallot/)).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('heading', { name: '16 to buy' })).toBeVisible();
  await line(page, /^2 onions/).click();
  await expect(page.getByRole('heading', { name: '15 to buy' })).toBeVisible();
  await look(page, testInfo, 'groceries-ticked');

  await page.reload();
  await expect(line(page, /^1 shallot/)).toHaveAttribute('aria-checked', 'true');

  // Doubling the soup changes the onions' amount, so that tick goes; the shallot's stays.
  await openChoices(page, testInfo);
  const soup = page.getByRole('group', { name: `${SOUP} amount` });
  await soup.getByRole('button', { name: 'More' }).click();
  await soup.getByRole('button', { name: 'More' }).click();
  await expect(line(page, /^3 onions/)).toHaveAttribute('aria-checked', 'false');
  await expect(line(page, /^1 shallot/)).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('button', { name: 'Clear ticks' }).click();
  await expect(line(page, /^1 shallot/)).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('button', { name: 'Clear ticks' })).toHaveCount(0);
});

test('items added by hand join the list, stay, and go with Remove or once ticked and cleared', async ({
  page,
}, testInfo) => {
  await start(page);
  const field = page.getByRole('textbox', { name: /Add an item/ });

  await field.fill('2 lb apples');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(field).toHaveValue('');
  await field.fill('paper towels');
  await field.press('Enter');
  // Joined to the recipes' onions: 2 from the soup and the burgers, 2 by hand.
  await field.fill('2 onions');
  await field.press('Enter');

  await expect(section(page, 'Produce')).toContainText('2 lb apples');
  await expect(line(page, /^2 lb apples/)).toContainText('Added (2 lb)');
  await expect(section(page, 'Other')).toContainText('Paper towels');
  await expect(line(page, /^4 onions/)).toContainText(`${SOUP} (1) · Hamburgers (1) · Added (2)`);
  await expect(page.getByRole('heading', { name: '19 to buy' })).toBeVisible();
  await look(page, testInfo, 'groceries-added');

  // Kept on the device, whatever days are chosen.
  await page.reload();
  await openChoices(page, testInfo);
  const pressed = page.getByRole('group', { name: 'Days' }).getByRole('button', { pressed: true });
  // The fake Api answers after a short delay: wait for the chips before untoggling them.
  await expect(pressed).toHaveCount(7);
  while ((await pressed.count()) > 0) await pressed.first().click();
  await expect(page.getByText('Choose the days you are shopping for')).toBeVisible();
  await expect(line(page, /^2 lb apples/)).toBeVisible();
  await expect(line(page, /^2 onions/)).toContainText('Added (2)');
  await expect(line(page, /^2 onions/)).not.toContainText(SOUP);
  await page.getByRole('button', { name: 'Remove 2 onions' }).click();
  await expect(line(page, /onions/)).toHaveCount(0);

  // Ticked and cleared: bought, so gone. Unticked ones stay.
  await line(page, /^2 lb apples/).click();
  await page.getByRole('button', { name: 'Clear ticks' }).click();
  await expect(line(page, /apples/)).toHaveCount(0);
  await expect(line(page, /^Paper towels/)).toHaveAttribute('aria-checked', 'false');
});

async function middleOf(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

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

const groupOf = (page: Page, title: string) =>
  page
    .locator('[data-drop-key]')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });

test('drag a line to another section with the mouse; it stays there and is not ticked', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'A phone presses and holds (below).');
  await start(page);
  const shallot = line(page, /^1 shallot/);
  const from = await middleOf(shallot);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 10, { steps: 2 });
  // Lifted: every section is a place to drop it, the empty ones too.
  await expect(groupOf(page, 'Frozen')).toContainText('Drop here');
  // Frozen is below the window: bring it to the middle, as holding near the edge would.
  await groupOf(page, 'Frozen').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const to = await middleOf(groupOf(page, 'Frozen'));
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await expect(groupOf(page, 'Frozen')).toHaveClass(/cp-list-group--over/);
  await page.screenshot({ path: testInfo.outputPath('groceries-dragging.png') });
  await page.mouse.up();

  await expect(section(page, 'Frozen')).toContainText('1 shallot');
  await expect(section(page, 'Produce')).not.toContainText('shallot');
  await expect(line(page, /^1 shallot/)).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByText('Drop here')).toHaveCount(0);

  // Remembered on the device, by food.
  await page.reload();
  await expect(section(page, 'Frozen')).toContainText('1 shallot');

  // Let go outside any section: back where it was. Escape too.
  const again = await middleOf(line(page, /^1 shallot/));
  await page.mouse.move(again.x, again.y);
  await page.mouse.down();
  await page.mouse.move(again.x + 10, again.y + 10, { steps: 2 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(section(page, 'Frozen')).toContainText('1 shallot');

  // A plain click still ticks.
  await line(page, /^1 shallot/).click();
  await expect(line(page, /^1 shallot/)).toHaveAttribute('aria-checked', 'true');
});

test('press and hold a line to drag it to another section (phone)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'The desktop drags with the mouse (above).');
  await start(page);
  const shallot = line(page, /^1 shallot/);

  // A finger that moves before the hold ends is scrolling: nothing lifts.
  const s = await middleOf(shallot);
  await touch(page, 'touchstart', s.x, s.y);
  await touch(page, 'touchmove', s.x, s.y - 30);
  await page.waitForTimeout(700);
  await touch(page, 'touchend', s.x, s.y - 30);
  await expect(page.getByText('Drop here')).toHaveCount(0);

  // Hold: it lifts; drag it onto Meat and seafood, just below.
  await touch(page, 'touchstart', s.x, s.y);
  await expect(page.locator('li[data-dragging]')).toHaveCount(1);
  const to = await middleOf(groupOf(page, 'Meat and seafood'));
  for (let i = 1; i <= 8; i++) {
    await touch(page, 'touchmove', s.x, s.y + ((to.y - s.y) * i) / 8);
  }
  await expect(groupOf(page, 'Meat and seafood')).toHaveClass(/cp-list-group--over/);
  await page.screenshot({ path: testInfo.outputPath('groceries-holding.png') });
  await touch(page, 'touchend', s.x, to.y);

  await expect(section(page, 'Meat and seafood')).toContainText('1 shallot');
  await expect(line(page, /^1 shallot/)).toHaveAttribute('aria-checked', 'false');
});

test('a negative amount takes away what is already in the house', async ({ page }, testInfo) => {
  await start(page);
  const field = page.getByRole('textbox', { name: /Add an item/ });
  await expect(page.getByRole('heading', { name: '17 to buy' })).toBeVisible();

  // 1 onion each for the soup and the burgers, 1 already at home.
  await field.fill('-1 onion');
  await field.press('Enter');
  await expect(line(page, /^1 onion\b/)).toContainText(`${SOUP} (1) · Hamburgers (1) · Added (−1)`);

  // The burgers' tomato is already at home: nothing to buy, shown as done, not counted.
  await field.fill('-1 tomato');
  await field.press('Enter');
  const tomatoes = line(page, /^Tomatoes: none needed/);
  await expect(tomatoes).toHaveAttribute('aria-checked', 'true');
  await expect(tomatoes).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('heading', { name: '16 to buy' })).toBeVisible();
  await tomatoes.click({ force: true }); // Not tickable: Playwright would wait for it to be enabled.
  await expect(tomatoes).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: 'Clear ticks' })).toHaveCount(0);
  await look(page, testInfo, 'groceries-negative');

  // Removing it puts the tomato back on the list.
  await page.getByRole('button', { name: 'Remove Tomatoes: none needed' }).click();
  await expect(line(page, /^1 tomato/)).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('heading', { name: '17 to buy' })).toBeVisible();
});
