/**
 * The browser bookmark (design 6.6, From the browser bookmark; 6.7): taken from
 * the Household page and run on a recipe page that refuses the server (no canned
 * host answers for it) but opens for the person.
 */
import { fixturePhotoUrls } from '../../src/shared/fixtures';
import { expect, test, type Page } from './fixtures';

const SITE = 'https://recipes.example.com';

test.beforeEach(({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 900, 'the bookmark is for computers');
});

/** The Household page's section with the bookmark. */
const bookmarkSection = (page: Page) =>
  page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Add from your browser', exact: true }),
  });

async function signIn(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Penny' }).click();
  await expect(page.getByRole('button', { name: /You are Penny/ })).toBeVisible();
}

/** The bookmark's program, from the button on the Household page. */
async function bookmark(page: Page): Promise<string> {
  await page.goto('/household');
  const href = await bookmarkSection(page)
    .getByText('Add to Crowd Pleasers', { exact: true })
    .getAttribute('href');
  expect(href).toMatch(/^javascript:/);
  return decodeURIComponent(href!.slice('javascript:'.length));
}

/** Open a recipe page with a strict content policy and press the bookmark on it. */
async function press(page: Page, program: string, head: string, body = 'Gratin'): Promise<Page> {
  const asked: string[] = [];
  await page.context().route(`${SITE}/**`, (route) => {
    asked.push(route.request().url());
    return route.fulfill({
      contentType: 'text/html; charset=utf-8',
      headers: { 'content-security-policy': "default-src 'none'; script-src 'self'" },
      body: `<!doctype html><html><head>${head}</head><body>${body}</body></html>`,
    });
  });
  await page.goto(`${SITE}/gratin?a=1&b=2#comments`);
  const before = asked.length;
  const [form] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate((code) => {
      (0, eval)(code);
    }, program),
  ]);
  expect(asked.length, 'the bookmark asks the site for nothing').toBe(before);
  return form;
}

const head = `
  <title>Hasselback Gratin Recipe</title>
  <meta property="og:title" content="Hasselback Gratin Recipe">
  <meta property="og:image" content="${fixturePhotoUrls.risotto}">
  <script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: 'Hasselback Gratin',
    recipeYield: '6 servings',
    totalTime: 'PT2H',
    recipeIngredient: ['3 cups cream', '4 pounds potatoes & 1 crème fraîche'],
    recipeInstructions: [{ '@type': 'HowToStep', text: 'Bake at 400°F – until 100% brown.' }],
    review: [{ '@type': 'Review', reviewBody: 'Too rich' }],
  })}</script>`;

test('the bookmark opens the open page as a new dish, ready to save', async ({
  page,
}, testInfo) => {
  await signIn(page);
  const program = await bookmark(page);
  const form = await press(page, program, head);

  await expect(form.getByRole('heading', { name: 'New dish', level: 1 })).toBeVisible();
  await expect(form.getByLabel('Name')).toHaveValue('Hasselback Gratin');
  await expect(form.getByLabel('Link', { exact: true })).toHaveValue(`${SITE}/gratin?a=1&b=2`);
  const recipe = form.getByRole('textbox', { name: 'Recipe' });
  await expect(recipe).toHaveValue(/4 pounds potatoes & 1 crème fraîche/);
  await expect(recipe).toHaveValue(/Bake at 400°F – until 100% brown\./);
  await expect(form.getByText(/^Imported the title, photo, recipe and details/)).toBeVisible();
  // What was sent is out of the address bar.
  expect(new URL(form.url()).hash).toBe('');
  await form.screenshot({ path: testInfo.outputPath('form-from-bookmark.png'), fullPage: true });

  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form.getByRole('heading', { name: 'Hasselback Gratin', level: 1 })).toBeVisible();
  await expect(form.getByText('3 cups cream')).toBeVisible();
});

test('the headings among the ingredients on the page come along', async ({ page }) => {
  await signIn(page);
  const form = await press(
    page,
    await bookmark(page),
    head,
    `<h2>Ingredients</h2><h4 class="part">Sauce</h4><ul><li><span>3 cups</span> <b>cream</b></li></ul>
     <h4 class="part">Layers</h4><ul><li>4 pounds potatoes &amp; 1 crème fraîche</li></ul>`,
  );
  await expect(form.getByRole('textbox', { name: 'Recipe' })).toHaveValue(
    /- Sauce:\n- 3 cups cream\n- Layers:\n- 4 pounds potatoes & 1 crème fraîche/,
  );
});

test('a page without recipe data gives its name and image', async ({ page }) => {
  await signIn(page);
  const form = await press(page, await bookmark(page), '<title>Plain gratin | Example</title>');
  await expect(form.getByLabel('Name')).toHaveValue('Plain gratin');
  await expect(form.getByText(/^Imported the title from/)).toBeVisible();
});

test('a page with too much data to send still gives its name', async ({ page }) => {
  await signIn(page);
  const data = JSON.stringify({ '@type': 'Recipe', name: 'Huge', x: 'a'.repeat(1_600_000) });
  const form = await press(
    page,
    await bookmark(page),
    `<title>Huge gratin</title><script type="application/ld+json">${data}</script>`,
  );
  await expect(form.getByLabel('Name')).toHaveValue('Huge gratin');
  await expect(form.getByText(/^Imported the title from/)).toBeVisible();
});

test('when the recipe did not come along, the form says so', async ({ page }) => {
  await signIn(page);
  // As after signing in to the app on the way: the link is there, the rest is lost.
  await page.goto(`/dishes/new?link=${encodeURIComponent(`${SITE}/gratin`)}&from=page`);
  await expect(page.getByText(/^The recipe did not come along\./)).toBeVisible();
  // Another link is a pasted link like any other.
  await page.getByLabel('Link', { exact: true }).fill(`${SITE}/other`);
  await page.getByLabel('Link', { exact: true }).blur();
  await expect(page.getByText(/^Paste a recipe link/)).toBeVisible();
});

test('the Household page offers it to drag, and pressing it there says so', async ({
  page,
}, testInfo) => {
  await signIn(page);
  await page.goto('/household');
  const section = bookmarkSection(page);
  await section.getByText('Add to Crowd Pleasers', { exact: true }).click();
  await expect(section.getByRole('status')).toContainText('Drag it to the bookmarks bar');
  await expect(page).toHaveURL(/\/household$/);
  await page.screenshot({ path: testInfo.outputPath('household-bookmark.png'), fullPage: true });
});

test('a dish saved earlier with only its link is filled in, keeping what it has', async ({
  page,
}, testInfo) => {
  await signIn(page);
  const program = await bookmark(page);
  // As from the phone: the site's app shares a link the server cannot read.
  const shared = `${SITE}/gratin?b=2&a=1&smid=ck-recipe-iOS-share`;
  await page.goto(`/dishes/new?link=${encodeURIComponent(shared)}`);
  await expect(page.getByText(/^This page could not be read\./)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('form-unread.png') });
  await page.getByLabel('Name').fill('Our potato gratin');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const title = { name: 'Our potato gratin', level: 1 };
  await expect(page.getByRole('heading', title)).toBeVisible();
  const dishUrl = page.url();

  const form = await press(page, program, head);
  await expect(form.getByText('Edit dish')).toBeVisible();
  await expect(form.getByLabel('Name')).toHaveValue('Our potato gratin');
  await expect(form.getByLabel('Link', { exact: true })).toHaveValue(shared);
  await expect(form.getByRole('textbox', { name: 'Recipe' })).toHaveValue(/3 cups cream/);
  await expect(form.getByText(/^Imported the photo, recipe and details/)).toBeVisible();
  await form.screenshot({ path: testInfo.outputPath('form-filled-in.png'), fullPage: true });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toHaveURL(dishUrl);
  await expect(form.getByText('3 cups cream')).toBeVisible();

  // Pressed again: nothing left to fill in, and Cancel goes to the dish.
  const again = await press(page, program, head);
  await expect(again.getByText(/^This dish already has everything the page gives/)).toBeVisible();
  await again.getByRole('button', { name: 'Cancel' }).click();
  await expect(again.getByRole('heading', title)).toBeVisible();
});

test('Cancel on a new dish from the bookmark goes to the Dishes list', async ({ page }) => {
  await signIn(page);
  const form = await press(page, await bookmark(page), head);
  await expect(form.getByLabel('Name')).toHaveValue('Hasselback Gratin');
  await form.getByRole('button', { name: 'Cancel' }).click();
  await expect(form).toHaveURL(/\/dishes$/);
});
