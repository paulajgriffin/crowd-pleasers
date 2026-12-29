/**
 * Still to rate (design section 5; 6.1): the Plan lists, for the person picked
 * on the device, the last seven days' dinners they have given no stars to.
 * In the dev dataset Penny has one (three days back, two dishes), Hana one
 * (yesterday) and Theo none.
 */
import { expect, test, type Page } from './fixtures';

const pick = (page: Page, id: string) =>
  page.addInitScript((person) => localStorage.setItem('crowd-pleasers.person', person), id);

const list = (page: Page) => page.getByRole('region', { name: 'Still to rate' });

test('shows the picked person the dinners they have not rated, and leads to the sheet', async ({
  page,
}, testInfo) => {
  await pick(page, 'p-penny');
  await page.goto('/');
  const rows = list(page).getByRole('listitem');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Grilled chicken thighs, Ravioli');
  await page.screenshot({ path: testInfo.outputPath('plan-still-to-rate.png'), fullPage: true });

  await list(page)
    .getByRole('link', { name: /^Rate / })
    .click();
  await expect(page).toHaveURL(/\/days\/\d{4}-\d\d-\d\d\/rate$/);
  const chicken = page.getByRole('region', { name: 'Grilled chicken thighs' });
  await expect(chicken).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('sheet-from-still-to-rate.png') });

  // Stars on one of the day's two dishes are enough: back on the Plan the row is gone.
  await chicken
    .getByRole('group', { name: /Penny/ })
    .getByRole('button', { name: '4 stars', exact: true })
    .click();
  await expect(chicken.getByRole('button', { name: '4 stars, tap to clear' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(list(page)).toHaveCount(0);
});

test('is each person’s own', async ({ page }) => {
  await pick(page, 'p-theo');
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Rate', exact: true })).toBeVisible();
  await expect(list(page)).toHaveCount(0);

  await pick(page, 'p-hana');
  await page.goto('/');
  await expect(list(page).getByRole('listitem')).toHaveCount(1);
  await expect(list(page)).toContainText('Yesterday');
  await expect(list(page)).toContainText('Sheet-pan gnocchi with sausage');
});
