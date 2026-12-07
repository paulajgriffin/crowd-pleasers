import { expect, test } from './fixtures';

test('pick who you are; the choice persists; navigate the app', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Who are you?' })).toBeVisible();
  await page.getByRole('button', { name: 'Penny' }).click();

  const chip = page.getByRole('button', { name: /You are Penny/ });
  await expect(chip).toBeVisible();

  await page.reload();
  await expect(chip).toBeVisible();

  // Navigation works from the top bar (desktop) or the tab bar (phone).
  const nav = page.getByRole('navigation', { name: 'Main' }).locator('visible=true');
  await nav.getByRole('link', { name: 'Dishes' }).click();
  await expect(page).toHaveURL(/\/dishes$/);
  await nav.getByRole('link', { name: 'Household' }).click();
  await expect(page).toHaveURL(/\/household$/);

  // The chip reopens the picker; choosing someone else switches.
  await chip.click();
  await page.getByRole('button', { name: 'Theo' }).click();
  await expect(page.getByRole('button', { name: /You are Theo/ })).toBeVisible();

  await page.screenshot({ path: testInfo.outputPath('household.png'), fullPage: true });
});

test('the kit gallery renders without horizontal scroll', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Penny' }).click();
  await page.goto('/kit');
  await expect(page.getByRole('heading', { name: 'UI kit' })).toBeVisible();
  await expect(page.getByRole('group', { name: "Penny's rating" })).toBeVisible();

  // Tapping a star saves it; tapping it again clears it.
  const theo = page.getByRole('group', { name: "Theo's rating" });
  await theo.getByRole('button', { name: '3 stars', exact: true }).click();
  await expect(theo.getByRole('button', { name: '3 stars, tap to clear' })).toBeVisible();
  await theo.getByRole('button', { name: '3 stars, tap to clear' }).click();
  await expect(theo.getByRole('button', { pressed: true })).toHaveCount(0);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath('kit.png'), fullPage: true });
});
