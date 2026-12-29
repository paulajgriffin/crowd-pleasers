/**
 * Dishes that need details (design section 5; 6.1, 6.4 to 6.6): a dish with no
 * recipe text, until it gets one or someone says it needs none. In the dev
 * dataset Ravioli is planned and needs details; Pot roast is marked as needing
 * no recipe; Classic risotto has a recipe.
 */
import { expect, test, type Page } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
});

/** The names in the Dishes list, in order. */
const dishNames = (page: Page) =>
  page.locator('.dishes__list .cp-dish-card__name').allTextContents();

test('a planned dish with no recipe says so on the Plan, and one with a recipe does not', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  const day = (dish: string) =>
    page.locator('[data-date]').filter({ has: page.getByRole('link', { name: dish }) });
  // Ravioli is on a day to come, with no recipe.
  await expect(day('Ravioli').last()).toContainText('Needs details');
  // Classic risotto has one. Hamburgers too.
  await expect(day('Classic risotto').last()).not.toContainText('Needs details');
  await expect(day('Hamburgers').last()).not.toContainText('Needs details');
  await page.screenshot({ path: testInfo.outputPath('plan-needs-details.png'), fullPage: true });
});

test('the Dishes list counts them and lists them in a view of their own', async ({
  page,
}, testInfo) => {
  await page.goto('/dishes');
  const link = page.getByRole('link', { name: /need details$/ });
  await expect(link).toBeVisible();
  const count = Number((await link.textContent())!.match(/\d+/)![0]);
  await page.screenshot({ path: testInfo.outputPath('dishes-count.png') });

  await link.click();
  await expect(page).toHaveURL(/\/dishes\?needs=details$/);
  await expect(page.getByRole('heading', { name: 'Needs details' })).toBeVisible();
  await expect(page.locator('.dishes__list > li')).toHaveCount(count);
  const names = await dishNames(page);
  expect(names).toContain('Ravioli');
  expect(names).not.toContain('Pot roast');
  expect(names).not.toContain('Classic risotto');
  await page.screenshot({ path: testInfo.outputPath('dishes-needs-details.png'), fullPage: true });

  // Search works inside the view, and the way back is there.
  await page.getByRole('searchbox', { name: 'Search dishes' }).fill('ravi');
  await expect(page.locator('.dishes__list > li')).toHaveCount(1);
  await expect(page).toHaveURL(/needs=details/);
  await page.getByRole('link', { name: 'All dishes' }).click();
  await expect(page.getByRole('heading', { name: 'Dishes', exact: true })).toBeVisible();
});

test('the dish page says so and leads to the form, where it can be marked as needing none', async ({
  page,
}, testInfo) => {
  await page.goto('/dishes/d-ravioli');
  await expect(page.getByRole('heading', { name: 'No recipe yet' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('dish-needs-details.png'), fullPage: true });

  await page.getByRole('link', { name: 'Add details' }).click();
  await expect(page).toHaveURL(/\/dishes\/d-ravioli\/edit$/);
  const noRecipe = page.getByRole('button', { name: 'No recipe needed' });
  await expect(noRecipe).toHaveAttribute('aria-pressed', 'false');
  await noRecipe.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('form-no-recipe-needed.png') });
  await noRecipe.click();
  await expect(noRecipe).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  // Back on its page it no longer needs details, and it has left the view and the Plan's mark.
  await expect(page).toHaveURL(/\/dishes\/d-ravioli$/);
  await expect(page.getByRole('heading', { name: 'Ravioli' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No recipe yet' })).toHaveCount(0);
  // Moving around inside the app from here: the fake Api starts afresh on a page load.
  const nav = page.getByRole('navigation', { name: 'Main' });
  await nav.getByRole('link', { name: 'Dishes' }).click();
  await page.getByRole('link', { name: /need details$/ }).click();
  await expect(page.getByRole('heading', { name: 'Needs details' })).toBeVisible();
  await expect(page.locator('.dishes__list > li').first()).toBeVisible();
  expect(await dishNames(page)).not.toContain('Ravioli');
  await nav.getByRole('link', { name: 'Plan' }).click();
  await expect(page.getByRole('link', { name: 'Ravioli' }).first()).toBeVisible();
  await expect(
    page
      .locator('[data-date]')
      .filter({ has: page.getByRole('link', { name: 'Ravioli' }) })
      .last(),
  ).not.toContainText('Needs details');
});

test('a recipe typed into the form ends it, and the switch is only there while the box is empty', async ({
  page,
}) => {
  await page.goto('/dishes/d-ravioli/edit');
  const noRecipe = page.getByRole('button', { name: 'No recipe needed' });
  await expect(noRecipe).toBeVisible();
  await page.getByLabel('Recipe', { exact: true }).fill('Boil the ravioli. Toss with butter.');
  await expect(noRecipe).toHaveCount(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/dishes\/d-ravioli$/);
  await expect(page.getByText('Boil the ravioli.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No recipe yet' })).toHaveCount(0);
});

test('a dish marked as needing no recipe, and one with a recipe, say nothing', async ({ page }) => {
  await page.goto('/dishes/d-pot-roast');
  await expect(page.getByRole('heading', { name: 'Pot roast' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No recipe yet' })).toHaveCount(0);
  await page.goto('/dishes/d-pot-roast/edit');
  await expect(page.getByRole('button', { name: 'No recipe needed' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('a dish typed on the Plan needs details from the moment it is added', async ({ page }) => {
  await page.goto('/dishes/new');
  await page.getByLabel('Name').fill('Tuna melts');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tuna melts' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No recipe yet' })).toBeVisible();
});
