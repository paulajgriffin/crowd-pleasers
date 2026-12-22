/**
 * Ideas (design 6.9): four shelves of dishes to plan next, each card opening
 * its dish and scheduling it. On the fixtures every shelf has dishes:
 *   Most-loved     Pot roast (4.6, 12 ratings), Shrimp tacos (4.0, 3)
 *   Try something new  Miso salmon, Red lentil dal (never made, with a recipe)
 *   Bring it back      Lamb kofta (45 days ago), Pot roast (38 days ago)
 *   Your heavy rotation      Pot roast (made 4×), Mac and cheese (3×)
 * Ravioli (5.0) and the other dishes planned this week are on no shelf.
 */
import { expect, test, type Page, type TestInfo } from './fixtures';

async function start(page: Page) {
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.goto('/ideas');
  await expect(page.getByRole('heading', { name: 'Ideas', level: 1 })).toBeVisible();
  await expect(shelf(page, 'Most-loved')).toBeVisible();
}

const shelf = (page: Page, title: string) => page.getByRole('region', { name: title });
const cardNames = (page: Page, title: string) =>
  shelf(page, title).getByRole('heading', { level: 3 }).allInnerTexts();
const card = (page: Page, title: string, dish: string) =>
  shelf(page, title).getByRole('article').filter({ hasText: dish });

async function look(page: Page, testInfo: TestInfo, name: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true });
}

test('the four shelves, in order, with a reason on every card', async ({ page }, testInfo) => {
  await start(page);
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'Most-loved',
    'Try something new',
    'Bring it back',
    'Your heavy rotation',
  ]);
  await expect(shelf(page, 'Try something new')).toContainText('Never made, recipe ready');

  expect(await cardNames(page, 'Most-loved')).toEqual(['Pot roast', 'Shrimp tacos']);
  expect(await cardNames(page, 'Try something new')).toEqual(['Miso salmon', 'Red lentil dal']);
  expect(await cardNames(page, 'Bring it back')).toEqual(['Lamb kofta', 'Pot roast']);
  expect(await cardNames(page, 'Your heavy rotation')).toEqual(['Pot roast', 'Mac and cheese']);

  await expect(
    card(page, 'Most-loved', 'Pot roast').getByLabel('Average 4.6 out of 5, 12 ratings'),
  ).toBeVisible();
  await expect(card(page, 'Try something new', 'Miso salmon')).toContainText('Never made');
  await expect(card(page, 'Bring it back', 'Lamb kofta')).toContainText('Last made 6 weeks ago');
  await expect(card(page, 'Your heavy rotation', 'Pot roast')).toContainText('Made 4×');

  // Dishes already planned are offered nowhere.
  await expect(page.getByRole('main').getByText('Ravioli')).toHaveCount(0);

  await look(page, testInfo, 'ideas');
});

test('a link to the removed new recipe page goes to Ideas', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.goto('/ideas/new/n-peposo');
  await expect(page).toHaveURL(/\/ideas$/);
  await expect(shelf(page, 'Most-loved')).toBeVisible();
});

const mainNav = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' }).locator('visible=true');

test('Ideas is the third tab, and a card opens its dish', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.goto('/');
  await expect(mainNav(page).getByRole('link')).toHaveText([
    'Plan',
    'Dishes',
    'Ideas',
    'Groceries',
    'Household',
  ]);
  await mainNav(page).getByRole('link', { name: 'Ideas' }).click();
  await expect(page).toHaveURL(/\/ideas$/);
  await card(page, 'Try something new', 'Red lentil dal')
    .getByRole('link', { name: 'Red lentil dal' })
    .click();
  await expect(page.getByRole('heading', { name: 'Red lentil dal', level: 1 })).toBeVisible();
  await expect(page.getByText('Made in India')).toBeVisible();
});

test('schedule from a card: it stays, marked Scheduled, until you leave', async ({
  page,
}, testInfo) => {
  await start(page);
  await card(page, 'Most-loved', 'Pot roast')
    .getByRole('button', { name: 'Schedule Pot roast' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Schedule Pot roast' });
  const days = dialog.getByRole('list', { name: 'The next two weeks' });
  await expect(days.getByRole('listitem')).toHaveCount(14);
  await look(page, testInfo, 'ideas-schedule');

  await days.getByRole('button', { name: /Tomorrow/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Added Pot roast to' })).toBeVisible();

  // Every Pot roast card stays where it was, its button now "Scheduled".
  expect(await cardNames(page, 'Most-loved')).toEqual(['Pot roast', 'Shrimp tacos']);
  expect(await cardNames(page, 'Bring it back')).toEqual(['Lamb kofta', 'Pot roast']);
  expect(await cardNames(page, 'Your heavy rotation')).toEqual(['Pot roast', 'Mac and cheese']);
  const scheduled = page.getByRole('button', { name: 'Scheduled Pot roast' });
  await expect(scheduled).toHaveCount(3);
  await expect(scheduled.first()).toHaveText('Scheduled');
  await expect(scheduled.first()).toHaveClass(/cp-btn--primary/);
  await expect(page.getByRole('button', { name: 'Schedule Shrimp tacos' })).toHaveClass(
    /cp-btn--secondary/,
  );
  await look(page, testInfo, 'ideas-scheduled');

  // It still opens the list; tomorrow now has it.
  await scheduled.first().click();
  await expect(days.getByRole('button', { name: /Tomorrow/ })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // Leave and come back: planned now, so it is on no shelf.
  await mainNav(page).getByRole('link', { name: 'Dishes' }).click();
  await mainNav(page).getByRole('link', { name: 'Ideas' }).click();
  await expect(shelf(page, 'Most-loved')).toBeVisible();
  await expect(
    page.getByRole('main').getByRole('article').filter({ hasText: 'Pot roast' }),
  ).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveCount(0);

  await mainNav(page).getByRole('link', { name: 'Plan' }).click();
  const tomorrow = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toLocaleDateString('en-CA');
  });
  await expect(page.locator(`[data-date="${tomorrow}"]`)).toContainText('Pot roast');
});
