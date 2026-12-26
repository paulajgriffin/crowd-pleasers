/**
 * The whole loop in one pass (implementation plan, Phase 0.3 and Phase 3):
 * pick who you are → plan a dish for tonight by search → rate the day for
 * yourself and someone else → the cook on its dish page, the Plan card and the dish
 * page all reflect it. Plus the rules that cut across screens (design 7).
 *
 * Runs against the fake now and must pass unchanged against the real server
 * in Phase 3. The fake resets on every full page load, so each test does one
 * `goto` and then navigates inside the app.
 */
import { expect, test, type Page } from './fixtures';

async function browserToday(page: Page): Promise<string> {
  return page.evaluate(() =>
    new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(
      new Date(),
    ),
  );
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const day = (page: Page, date: string) => page.locator(`[data-date="${date}"]`);
const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' }).locator('visible=true');

test('plan, rate, review: the core loop', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Penny' }).click();
  const today = await browserToday(page);
  const tonight = day(page, today);

  // Plan: add Lemon pasta (never cooked) to tonight by search. "+" opens the
  // day's dialog on a phone; on desktop it picks the day for the recipe box.
  await tonight.getByRole('button', { name: /^Add a dish to / }).click();
  if (testInfo.project.name === 'desktop') {
    const box = page.getByRole('complementary', { name: /^Adding to / });
    const search = box.getByRole('searchbox');
    await search.fill('lemon');
    await expect(box.getByRole('listitem').filter({ hasText: 'Lemon pasta' })).toBeVisible();
    await search.press('Enter');
  } else {
    const search = page.getByRole('dialog', { name: /^Add a dish to / }).getByRole('combobox');
    await search.fill('lemon');
    await expect(page.getByRole('option', { name: /Lemon pasta/ })).toBeVisible();
    await search.press('Enter');
  }
  await expect(tonight.getByRole('article').filter({ hasText: 'Lemon pasta' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Rate the day.
  await tonight.getByRole('link', { name: 'Rate', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/days/${today}/rate`));
  const pasta = page.getByRole('region', { name: 'Lemon pasta' });
  await expect(pasta).toBeVisible();

  // Penny (first and open): stars, comment, I made it.
  await pasta
    .getByRole('group', { name: /^Penny's rating/ })
    .getByRole('button', { name: '4 stars', exact: true })
    .click();
  await pasta.getByRole('textbox', { name: /^Penny's comment/ }).fill('Needs more zest');
  await pasta.getByRole('button', { name: 'I made it' }).click();

  // Theo: open the row, stars and a comment.
  await pasta.getByRole('button', { name: /^Theo/ }).click();
  await pasta
    .getByRole('group', { name: /^Theo's rating/ })
    .getByRole('button', { name: '5 stars', exact: true })
    .click();
  await pasta.getByRole('textbox', { name: /^Theo's comment/ }).fill('Best pasta ever');

  // Done right away: pending comments must still save on the way out.
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/$/);

  // The Plan card shows the cook average.
  const card = tonight.getByRole('article').filter({ hasText: 'Lemon pasta' });
  await expect(card).toContainText('4.5');

  // The dish page, at tonight's cook, reflects everything, read-only, with Edit ratings.
  await card.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/dishes\/d-lemon-pasta\?cook=/);
  // The page's own heading: the desktop Plan names the dish twice (its day, the recipe box).
  await expect(page.getByRole('heading', { level: 1, name: 'Lemon pasta' })).toBeVisible();
  const cook = page.getByRole('group', { name: 'This cook' });
  await expect(cook.getByText('Made by Penny')).toBeVisible();
  await expect(cook.getByText('“Needs more zest”')).toBeVisible();
  await expect(cook.getByText('“Best pasta ever”')).toBeVisible();
  await expect(cook.getByRole('link', { name: /Edit ratings/ })).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);

  // The dish page: average, cooked once, last cooked, per person, history comment.
  await page.goto('/dishes/d-lemon-pasta');
  const summary = page.getByLabel('Summary');
  await expect(summary).toContainText('4.5');
  await expect(summary).toContainText('Cooked 1×');
  await expect(summary).toContainText('Last cooked');
  const byPerson = page.getByLabel('Average by person');
  await expect(byPerson).toContainText('Penny');
  await expect(byPerson).toContainText('4.0');
  await expect(byPerson).toContainText('Theo');
  await expect(byPerson).toContainText('5.0');
  await expect(page.getByLabel('Last time')).toContainText('Needs more zest');

  // Lemon pasta has now been cooked, so it can no longer be deleted.
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Delete/ })).toHaveCount(0);

  // And it shows as cooked in the Dishes list.
  await nav(page).getByRole('link', { name: 'Dishes' }).click();
  const row = page.getByRole('article').filter({ hasText: 'Lemon pasta' });
  await expect(row).toContainText('Cooked 1×');
});

test('rules across screens: unmade plans, moves and removals', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Penny' }).click();
  const today = await browserToday(page);

  // A past dish nobody rated shows greyed "No feedback" on the Plan, and counts as cooked.
  // Shakshuka was planned 8 days ago: two "Earlier" weeks back.
  await page.getByRole('button', { name: /Earlier/ }).click();
  await expect(day(page, addDays(today, -7))).toBeVisible();
  await page.getByRole('button', { name: /Earlier/ }).click();
  const shakshukaDay = day(page, addDays(today, -8));
  await expect(shakshukaDay).toContainText('No feedback');
  await nav(page).getByRole('link', { name: 'Dishes' }).click();
  // (The desktop Plan has Shakshuka in its recipe box too: wait for the Dishes list.)
  await expect(page.getByRole('heading', { level: 1, name: 'Dishes' })).toBeVisible();
  await expect(page.getByRole('article').filter({ hasText: 'Shakshuka' })).toContainText(
    'Cooked 1×',
  );

  // A rated cook cannot move into the future.
  await nav(page).getByRole('link', { name: 'Plan' }).click();
  const soupActions = page.getByRole('button', { name: /^Actions for Black bean soup/ });
  await soupActions.click();
  await page.getByRole('menuitem', { name: 'Move to another day' }).click();
  const dialog = page.getByRole('dialog', { name: /^Move Black bean soup/ });
  await dialog.getByLabel(/^From /).fill(addDays(today, 3));
  await dialog.getByRole('button', { name: 'Move' }).click();
  await expect(dialog).toContainText('cannot move to a future day');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // Removing a rated cook asks first and says what will be lost.
  await soupActions.click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  const confirm = page.getByRole('dialog', { name: /^Remove Black bean soup/ });
  await expect(confirm).toContainText('This deletes 1 rating.');
  await confirm.getByRole('button', { name: 'Remove' }).click();
  await expect(
    day(page, today).getByRole('article').filter({ hasText: 'Black bean soup' }),
  ).toHaveCount(0);

  // Removing an untouched cook needs no confirmation.
  await page.getByRole('button', { name: /^Actions for Burst tomato galette/ }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(day(page, today).getByRole('article')).toHaveCount(1);
});
