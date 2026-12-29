/**
 * Still to rate (design section 5; 6.1): the Plan's header tells the person
 * picked on the device how many of the last seven days' dinners they have
 * given no stars to. In the dev dataset Penny has one (three days back, two
 * dishes), Hana two (yesterday, and four days back) and Theo none.
 */
import { expect, test, type Page } from './fixtures';

const pick = (page: Page, id: string) =>
  page.addInitScript((person) => localStorage.setItem('crowd-pleasers.person', person), id);

/** Where today's dinner starts on the page: Still to rate must never move it. */
const todayTop = async (page: Page) =>
  (await page.getByRole('link', { name: 'Rate', exact: true }).boundingBox())!.y;

test('with one dinner, the button opens its sheet, and goes once it is rated', async ({
  page,
}, testInfo) => {
  await pick(page, 'p-penny');
  await page.goto('/');
  const button = page.getByRole('link', { name: /^1 to rate/ });
  await expect(button).toHaveAccessibleName(/Grilled chicken thighs, Ravioli$/);
  await page.screenshot({ path: testInfo.outputPath('plan-one-to-rate.png') });

  await button.click();
  await expect(page).toHaveURL(/\/days\/\d{4}-\d\d-\d\d\/rate$/);
  const chicken = page.getByRole('region', { name: 'Grilled chicken thighs' });
  await expect(chicken).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('sheet-from-still-to-rate.png') });

  // Stars on one of the day's two dishes are enough: back on the Plan the button is gone.
  await chicken
    .getByRole('group', { name: /Penny/ })
    .getByRole('button', { name: '4 stars', exact: true })
    .click();
  await expect(chicken.getByRole('button', { name: '4 stars, tap to clear' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('link', { name: 'Rate', exact: true })).toBeVisible();
  await expect(page.getByText(/to rate$/)).toHaveCount(0);
});

test('with several, the button opens a list of them, each leading to its sheet', async ({
  page,
}, testInfo) => {
  await pick(page, 'p-hana');
  await page.goto('/');
  const button = page.getByRole('button', { name: '2 to rate' });
  await expect(button).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('plan-two-to-rate.png') });

  await button.click();
  const dinners = page.getByRole('menu', { name: 'Still to rate' }).getByRole('menuitem');
  await expect(dinners).toHaveCount(2);
  await expect(dinners.first()).toContainText('Yesterday');
  await expect(dinners.first()).toContainText('Sheet-pan gnocchi with sausage');
  await page.screenshot({ path: testInfo.outputPath('plan-two-to-rate-open.png') });

  await dinners.first().click();
  await expect(page).toHaveURL(/\/days\/\d{4}-\d\d-\d\d\/rate$/);
  const gnocchi = page.getByRole('region', { name: 'Sheet-pan gnocchi with sausage' });
  await gnocchi
    .getByRole('group', { name: /Hana/ })
    .getByRole('button', { name: '5 stars', exact: true })
    .click();
  await expect(gnocchi.getByRole('button', { name: '5 stars, tap to clear' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();

  // One left: now the button goes straight to it.
  await expect(page.getByRole('link', { name: /^1 to rate/ })).toBeVisible();
});

test('is each person’s own, and never moves today down', async ({ page }) => {
  await pick(page, 'p-theo');
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Rate', exact: true })).toBeVisible();
  await expect(page.getByText(/to rate$/)).toHaveCount(0);
  const without = await todayTop(page);

  await pick(page, 'p-hana');
  await page.goto('/');
  await expect(page.getByRole('button', { name: '2 to rate' })).toBeVisible();
  expect(await todayTop(page)).toBe(without);
});
