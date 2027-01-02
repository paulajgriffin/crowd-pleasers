/**
 * Search by ingredient (design section 5, Search by ingredient): search on the
 * Dishes list (6.4) and on the Plan (6.1) finds a dish by the foods in its
 * ingredient list, and a dish found that way shows the ingredient.
 */
import { expect, test, type Page } from './fixtures';

async function start(page: Page, path: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Penny' }).click();
  await expect(page.getByRole('button', { name: /You are Penny/ })).toBeVisible();
  await page.goto(path);
}

/** Check for sideways scroll, let remote photos arrive, and take a screenshot. */
async function look(page: Page, path: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
  await page.screenshot({ path });
}

const cards = (page: Page) => page.getByRole('main').getByRole('article');
const dishNames = (page: Page) =>
  page.getByRole('main').getByRole('heading', { level: 3 }).allInnerTexts();

test('the Dishes list finds dishes by an ingredient, and each says which', async ({
  page,
}, testInfo) => {
  await start(page, '/dishes');
  const search = page.getByRole('searchbox', { name: 'Search dishes' });

  // No name and no tag has the word: two ingredient lists do.
  await search.fill('cheddar');
  await expect(page.getByText('2 dishes', { exact: true })).toBeVisible();
  expect((await dishNames(page)).sort()).toEqual(['Hamburgers', 'Mac and cheese']);
  // The ingredient as the recipe writes it, up to its food, after the dish's numbers.
  await expect(cards(page).filter({ hasText: 'Mac and cheese' })).toContainText(
    '12 ounces cheddar',
  );
  await expect(cards(page).filter({ hasText: 'Mac and cheese' })).not.toContainText('grated');
  await expect(cards(page).filter({ hasText: 'Hamburgers' })).toContainText('4 slices cheddar');
  await look(page, testInfo.outputPath('dishes-found-by-ingredient.png'));

  // Every word typed must be found: two foods, both in one dish.
  await search.fill('cheddar macaroni');
  await expect(page.getByText('1 dish', { exact: true })).toBeVisible();
  await expect(cards(page)).toContainText('1 pound macaroni, 12 ounces cheddar');
  await search.fill('cheddar spinach');
  await expect(cards(page)).toHaveCount(0);

  // A dish found by its name shows no ingredient, though its list has the word too.
  await search.fill('risotto');
  await expect(page.getByText('1 dish', { exact: true })).toBeVisible();
  await expect(cards(page)).not.toContainText('arborio');
  // Singular and plural are one, and a word need only begin the food's.
  await search.fill('bun');
  await expect(cards(page).filter({ hasText: 'Hamburgers' })).toContainText('4 hamburger buns');

  // A kind of food finds the foods of that kind: no list here says "cheese" but the cheesecake's.
  await search.fill('cheese');
  await expect(cards(page).filter({ hasText: 'Hamburgers' })).toContainText('4 slices cheddar');
  await expect(cards(page).filter({ hasText: 'Classic risotto' })).toContainText(
    '1 ounce Parmesan',
  );
  await look(page, testInfo.outputPath('dishes-found-by-kind.png'));
  // One way: a cheddar is a cheese, and a cheese is not a cheddar.
  await search.fill('cheddar');
  await expect(page.getByText('2 dishes', { exact: true })).toBeVisible();
  await expect(cards(page).filter({ hasText: 'Classic risotto' })).toHaveCount(0);
});

test('the Plan’s search finds them too, after the dishes found by name', async ({
  page,
}, testInfo) => {
  const desktop = testInfo.project.name === 'desktop';
  await start(page, '/');
  const tonight = page.locator('[data-date]').filter({ hasText: 'Today' }).first();
  await tonight.getByRole('button', { name: /^Add a dish to / }).click();

  const box = desktop
    ? page.getByRole('complementary', { name: /^Adding to / })
    : page.getByRole('dialog', { name: /^Add a dish to / });
  const field = desktop ? box.getByRole('searchbox') : box.getByRole('combobox');
  const results = desktop
    ? box.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Add / }) })
    : page.getByRole('option');
  const result = (name: string) => results.filter({ hasText: name });

  await field.fill('cheddar');
  await expect(result('Mac and cheese')).toContainText('12 ounces cheddar');
  // Hamburgers are planned this week: in the recipe box the day they are on comes first.
  await expect(result('Hamburgers')).toContainText('4 slices cheddar');
  if (desktop) await expect(result('Hamburgers')).toContainText(/On \w+, \w+ \d+/);
  await look(page, testInfo.outputPath('plan-found-by-ingredient.png'));

  // By relevance: the dishes named for the word first, the one with it in its stock last.
  await field.fill('chicken');
  await expect(result('Classic risotto')).toContainText('6 cups chicken stock');
  const names = await results.allInnerTexts();
  const at = (name: string) => names.findIndex((text) => text.includes(name));
  expect(at('Chicken makhani')).toBeGreaterThanOrEqual(0);
  expect(at('Grilled chicken thighs')).toBeGreaterThanOrEqual(0);
  expect(at('Classic risotto')).toBeGreaterThan(at('Chicken makhani'));
  expect(at('Classic risotto')).toBeGreaterThan(at('Grilled chicken thighs'));
  // A dish found by its name keeps its usual line.
  await expect(result('Chicken makhani')).not.toContainText('chicken stock');

  // Picking one puts it on the day, as any result does.
  await field.fill('cheddar');
  await expect(result('Mac and cheese')).toContainText('12 ounces cheddar');
  if (desktop) await result('Mac and cheese').getByRole('button', { name: /^Add / }).click();
  else await result('Mac and cheese').click();
  await expect(tonight.getByRole('article').filter({ hasText: 'Mac and cheese' })).toBeVisible();
});
