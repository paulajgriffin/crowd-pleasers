/**
 * Discover (design 6.9): new recipes from the sources' feeds, last on Ideas.
 * A card opens the recipe on its own site (the publisher gets the visit); only
 * then does it offer Save, which reads the page again like a pasted link.
 * The fixtures' current new recipes, in turn by source:
 *   Sticky Miso Chicken (Bon Appétit, yesterday), Peposo (NYT Cooking),
 *   Skillet pierogi (Smitten Kitchen), Hot Honey Brussels Sprouts,
 *   Spiced Lentil Stew, Simple chicken tacos, Anchovy-Garlic Pasta.
 * Not shown: a roundup with no recipe, a hidden pie, one 40 days old, and the
 * Black bean soup page, which a dish already links to.
 */
import { expect, test, type Page, type TestInfo } from './fixtures';

const SHELF = [
  'Sticky Miso Chicken',
  'Peposo (Peppery Beef Stew With Red Wine)',
  'Skillet pierogi with mushrooms',
  'Hot Honey Brussels Sprouts',
  'Spiced Lentil Stew With Winter Squash',
  'Simple chicken tacos',
  'Anchovy-Garlic Pasta',
];

/** The sources' own sites, as the browser opens them: a stand-in page, never the internet. */
const SITES = /^https:\/\/(www\.bonappetit\.com|cooking\.nytimes\.com|smittenkitchen\.com)\//;

async function start(page: Page, path = '/ideas') {
  await page.addInitScript(() => localStorage.setItem('crowd-pleasers.person', 'p-penny'));
  await page.context().route(SITES, (route) =>
    route.request().resourceType() === 'document'
      ? route.fulfill({
          contentType: 'text/html',
          body: '<title>The recipe, on its site</title>',
        })
      : route.continue(),
  );
  await page.goto(path);
}

const discover = (page: Page) => page.getByRole('region', { name: 'Discover' });
const names = (page: Page) => discover(page).getByRole('heading', { level: 3 }).allInnerTexts();
const card = (page: Page, name: string) =>
  discover(page).getByRole('article').filter({ hasText: name });
const mainNav = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' }).locator('visible=true');
/** The line at the top of the page ("Loading…" is a status too). */
const status = (page: Page) => page.getByRole('status').filter({ hasNotText: 'Loading' });

/** Click something that opens the recipe's site in a new tab; check where it went, then close it. */
async function openOnSite(page: Page, click: () => Promise<void>, url: string) {
  const popup = page.waitForEvent('popup');
  await click();
  const tab = await popup;
  await expect(tab).toHaveURL(url);
  await tab.close();
}

async function look(page: Page, testInfo: TestInfo, name: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true });
}

test('Discover is last, in turn by source, each card offering Open', async ({ page }, testInfo) => {
  await start(page);
  await expect(discover(page)).toBeVisible();
  await expect(discover(page)).toContainText('New from sites we trust');
  expect(await names(page)).toEqual(SHELF);
  await expect(card(page, 'Sticky Miso Chicken')).toContainText('Bon Appétit · yesterday');
  await expect(card(page, 'Peposo')).toContainText('NYT Cooking · 3 days ago');
  for (const gone of ['Thanksgiving', 'Pecan', 'Apple Crumb', 'black bean']) {
    await expect(discover(page).getByText(gone, { exact: false })).toHaveCount(0);
  }
  // Read it on its site first: nothing offers Save yet.
  const open = card(page, 'Sticky Miso Chicken').getByRole('link', {
    name: 'Open Sticky Miso Chicken on Bon Appétit (new tab)',
  });
  await expect(open).toHaveAttribute(
    'href',
    'https://www.bonappetit.com/recipe/sticky-miso-chicken',
  );
  await expect(open).toHaveAttribute('target', '_blank');
  await expect(discover(page).getByRole('button', { name: /^Save / })).toHaveCount(0);
  await discover(page).scrollIntoViewIfNeeded();
  await look(page, testInfo, 'discover');
});

test('open a recipe on its site, then save it: it stays, marked Saved, then becomes a dish', async ({
  page,
}, testInfo) => {
  await start(page);
  const miso = card(page, 'Sticky Miso Chicken');
  await openOnSite(
    page,
    () => miso.getByRole('link', { name: /^Open Sticky Miso Chicken/ }).click(),
    'https://www.bonappetit.com/recipe/sticky-miso-chicken',
  );
  await miso.getByRole('button', { name: 'Save Sticky Miso Chicken' }).click();
  await expect(status(page)).toContainText('Saved Sticky Miso Chicken to Dishes.');
  const saved = miso.getByRole('link', { name: 'Saved Sticky Miso Chicken: open the dish' });
  await expect(saved).toHaveText('Saved');
  await expect(saved).toHaveClass(/cp-btn--primary/);
  // Nothing moves.
  expect(await names(page)).toEqual(SHELF);
  await discover(page).scrollIntoViewIfNeeded();
  await look(page, testInfo, 'discover-saved');

  // The dish has the recipe from its page, read again on Save.
  await status(page).getByRole('link', { name: 'Open dish' }).click();
  await expect(page.getByRole('heading', { name: 'Sticky Miso Chicken', level: 1 })).toBeVisible();
  await expect(page.getByText('3 tablespoons white miso')).toBeVisible();
  await expect(page.getByRole('link', { name: /bonappetit\.com/ })).toBeVisible();

  // Back on Ideas: a dish now, never made and with a link.
  await mainNav(page).getByRole('link', { name: 'Ideas' }).click();
  await expect(discover(page)).toBeVisible();
  // Bon Appétit still takes the first turn, with its next newest.
  await expect(discover(page).getByRole('heading', { level: 3 })).toHaveText([
    'Hot Honey Brussels Sprouts',
    'Peposo (Peppery Beef Stew With Red Wine)',
    'Skillet pierogi with mushrooms',
    'Anchovy-Garlic Pasta',
    'Spiced Lentil Stew With Winter Squash',
    'Simple chicken tacos',
  ]);
  await expect(
    page
      .getByRole('region', { name: 'Try something new' })
      .getByRole('heading', { name: 'Sticky Miso Chicken' }),
  ).toBeVisible();
});

test('tapping the card opens the site too, and this device remembers it', async ({ page }) => {
  await start(page);
  const sprouts = card(page, 'Hot Honey');
  await openOnSite(
    page,
    () =>
      sprouts.getByRole('link', { name: /^Hot Honey Brussels Sprouts, on Bon Appétit/ }).click(),
    'https://www.bonappetit.com/recipe/roasted-brussels-sprouts-with-warm-honey-glaze',
  );
  await expect(
    sprouts.getByRole('button', { name: 'Save Hot Honey Brussels Sprouts' }),
  ).toBeVisible();
  await page.reload();
  await expect(
    card(page, 'Hot Honey').getByRole('button', { name: 'Save Hot Honey Brussels Sprouts' }),
  ).toBeVisible();
  // The others still offer Open.
  await expect(card(page, 'Peposo').getByRole('link', { name: /^Open Peposo/ })).toBeVisible();
});

test('a recipe from a subscription site saves as a link, without its recipe', async ({ page }) => {
  await start(page);
  const peposo = card(page, 'Peposo');
  await openOnSite(
    page,
    () => peposo.getByRole('link', { name: /^Open Peposo/ }).click(),
    'https://cooking.nytimes.com/recipes/794263551-peposo-tuscan-beef-stew',
  );
  await peposo.getByRole('button', { name: /^Save Peposo/ }).click();
  await expect(status(page)).toContainText(
    'Saved Peposo (Peppery Beef Stew With Red Wine) to Dishes, without its recipe.',
  );
  await status(page).getByRole('link', { name: 'Open dish' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Peposo (Peppery Beef Stew With Red Wine)',
  );
  await expect(page.getByRole('link', { name: /cooking\.nytimes\.com/ })).toBeVisible();
  await expect(page.getByText('1 bottle Chianti')).toHaveCount(0);
});

test('Not for us hides a recipe for the household, with Undo', async ({ page }) => {
  await start(page);
  await card(page, 'Hot Honey')
    .getByRole('button', { name: /More for Hot Honey/ })
    .click();
  await page.getByRole('menuitem', { name: 'Not for us' }).click();
  await expect(card(page, 'Hot Honey')).toHaveCount(0);
  await expect(status(page)).toContainText('Hidden Hot Honey Brussels Sprouts.');

  await status(page).getByRole('button', { name: 'Undo' }).click();
  await expect(status(page)).toHaveCount(0);
  await expect(card(page, 'Hot Honey')).toHaveCount(1);
  expect(await names(page)).toEqual(SHELF);

  // Hidden for good: gone after a reload.
  await card(page, 'Hot Honey')
    .getByRole('button', { name: /More for Hot Honey/ })
    .click();
  await page.getByRole('menuitem', { name: 'Not for us' }).click();
  await expect(status(page)).toContainText('Hidden');
  await page.reload();
  await expect(discover(page)).toBeVisible();
  if (process.env.E2E_API !== 'fake') {
    // The fake starts again from the fixtures on every load.
    await expect(card(page, 'Hot Honey')).toHaveCount(0);
  }
});

test('saving a recipe whose name a dish already has makes nothing', async ({ page }) => {
  await start(page, '/dishes/new');
  await page.getByLabel('Name').fill('Anchovy-garlic pasta');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Anchovy-garlic pasta', level: 1 })).toBeVisible();

  await mainNav(page).getByRole('link', { name: 'Ideas' }).click();
  const pasta = card(page, 'Anchovy-Garlic Pasta');
  await openOnSite(
    page,
    () => pasta.getByRole('link', { name: /^Open Anchovy-Garlic Pasta/ }).click(),
    'https://www.bonappetit.com/recipe/anchovy-garlic-pasta',
  );
  await pasta.getByRole('button', { name: 'Save Anchovy-Garlic Pasta' }).click();
  await expect(status(page)).toContainText('You already have a dish called Anchovy-garlic pasta.');
  await status(page).getByRole('link', { name: 'Open it' }).click();
  await expect(page.getByRole('heading', { name: 'Anchovy-garlic pasta', level: 1 })).toBeVisible();
});

test('an old new recipe link goes to Ideas', async ({ page }) => {
  await start(page, '/ideas/new/n-peposo');
  await expect(page).toHaveURL(/\/ideas$/);
  await expect(discover(page)).toBeVisible();
});
