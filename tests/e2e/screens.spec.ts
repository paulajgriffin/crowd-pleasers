/**
 * A screenshot of every screen at phone and desktop sizes, for the consistency
 * pass and the mockup review. Writes to test-results/<test>/<name>.png.
 * Asserts only that nothing scrolls sideways.
 */
import { expect, test, type Page, type TestInfo } from './fixtures';

async function shoot(page: Page, testInfo: TestInfo, name: string) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((img) =>
        img.complete ? null : new Promise((r) => img.addEventListener('load', r, { once: true })),
      ),
    );
  });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true });
}

test('every screen', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  // Make lazy images load for full-page shots.
  await page.addInitScript(() => {
    Object.defineProperty(HTMLImageElement.prototype, 'loading', { set() {}, get: () => 'eager' });
  });

  await page.goto('/');
  await expect(page.getByRole('link', { name: /Rate/ }).first()).toBeVisible();
  await shoot(page, testInfo, '01-plan');

  const bootstrapToday = await page.evaluate(() => {
    const d = new Date();
    return d.toLocaleDateString('en-CA');
  });

  await page.goto(`/days/${bootstrapToday}/rate`);
  await expect(page.getByRole('button', { name: 'Done' })).toBeVisible();
  await shoot(page, testInfo, '02-rate-tonight');

  await page.goto('/cooks/c-05');
  await expect(page.getByRole('heading', { name: 'Shrimp tacos' })).toBeVisible();
  await shoot(page, testInfo, '03-cook-summary');

  await page.goto('/cooks/c-07');
  await expect(page.getByRole('heading', { name: 'Shakshuka' })).toBeVisible();
  await shoot(page, testInfo, '04-cook-no-feedback');

  await page.goto('/cooks/c-18');
  await expect(page.getByRole('heading', { name: 'Hamburgers' })).toBeVisible();
  await shoot(page, testInfo, '05-cook-future');

  await page.goto('/ideas');
  await expect(page.getByRole('heading', { name: 'Most-loved' })).toBeVisible();
  await shoot(page, testInfo, '05b-ideas');

  await page.goto('/dishes');
  await expect(page.getByRole('heading', { name: 'Dishes' })).toBeVisible();
  await shoot(page, testInfo, '06-dishes');

  await page.goto('/dishes/d-risotto');
  await expect(page.getByRole('heading', { name: 'Classic risotto' })).toBeVisible();
  await shoot(page, testInfo, '07-dish-risotto');

  await page.goto('/dishes/d-lemon-pasta');
  await expect(page.getByRole('heading', { name: 'Lemon pasta' })).toBeVisible();
  await shoot(page, testInfo, '08-dish-never-cooked');

  await page.goto('/dishes/d-chicken/edit');
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
  await shoot(page, testInfo, '09-dish-edit');

  await page.goto('/household');
  await expect(page.getByRole('heading', { name: 'Household' })).toBeVisible();
  await shoot(page, testInfo, '10-household');

  // Cooking is done from the dish page (design 6.12): tonight's soup, and a dish planned ahead.
  await page.goto('/dishes/d-soup?cook=c-15');
  await expect(page.getByRole('heading', { name: /^Black bean soup/, level: 1 })).toBeVisible();
  await shoot(page, testInfo, '11-dish-tonight');

  await page.goto('/dishes/d-risotto?cook=c-20');
  await expect(page.getByRole('heading', { name: 'Classic risotto', level: 1 })).toBeVisible();
  await shoot(page, testInfo, '12-dish-planned');
});
