/** Dishes list, dish page and dish form (design 6.4–6.6), against the fake Api. */
import { expect, test, type Locator, type Page } from './fixtures';

async function start(page: Page, path = '/dishes') {
  await page.goto('/');
  await page.getByRole('button', { name: 'Penny' }).click();
  await expect(page.getByRole('button', { name: /You are Penny/ })).toBeVisible();
  await page.goto(path);
}

const dishNames = (page: Page) =>
  page.getByRole('main').getByRole('heading', { level: 3 }).allInnerTexts();

async function expectNoSideScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Check for sideways scroll, let remote photos arrive, and take a full-page screenshot. */
async function look(page: Page, path: string) {
  await expectNoSideScroll(page);
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
  await page.screenshot({ path, fullPage: true });
}

/** A small real PNG drawn by the browser, so it decodes and downsizes like a photo. */
async function makePng(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 72;
    const g = c.getContext('2d')!;
    g.fillStyle = '#c24a2c';
    g.fillRect(0, 0, 96, 72);
    g.fillStyle = '#e0a126';
    g.fillRect(24, 18, 48, 36);
    return c.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.split(',')[1]!, 'base64');
}

const visibleLink = (page: Page, name: string) =>
  page.getByRole('link', { name, exact: true }).locator('visible=true').first();

test('the list searches and sorts', async ({ page }, testInfo) => {
  await start(page);
  await expect(page.getByRole('heading', { name: 'Dishes', level: 1 })).toBeVisible();
  await expect(page.getByText('17 dishes', { exact: true })).toBeVisible();

  // Newest dish first is the default: Lemon pasta was added last.
  const sort = page.getByLabel('Sort by');
  await expect(sort).toHaveValue('added');
  expect((await dishNames(page))[0]).toBe('Lemon pasta');

  // Never-cooked dishes say so; cooked ones show their numbers.
  const lemon = page.getByRole('article').filter({ hasText: 'Lemon pasta' });
  await expect(lemon.getByText('Never cooked')).toBeVisible();
  const tacos = page.getByRole('article').filter({ hasText: 'Shrimp tacos' });
  await expect(tacos.getByLabel('Average 4.0 out of 5, 3 ratings')).toBeVisible();
  await expect(tacos.getByText('Cooked 1×')).toBeVisible();
  await expect(tacos.getByText('Last cooked 10 days ago')).toBeVisible();

  await look(page, testInfo.outputPath('dishes-list.png'));

  await sort.selectOption({ label: 'Name A–Z' });
  await expect
    .poll(async () => (await dishNames(page)).slice(0, 3))
    .toEqual([
      'Black bean soup with toasted cumin seed crema',
      'Burst tomato galette with corn and zucchini',
      'Chicken makhani',
    ]);
  expect((await dishNames(page)).at(-1)).toBe('Shrimp tacos');

  await sort.selectOption({ label: 'Highest rated' });
  await expect.poll(async () => (await dishNames(page))[0]).toBe('Ravioli');

  await sort.selectOption({ label: 'Recently cooked' });
  await expect
    .poll(async () => (await dishNames(page)).slice(0, 2))
    .toEqual(['Black bean soup with toasted cumin seed crema', 'Sheet-pan gnocchi with sausage']);

  const search = page.getByRole('searchbox', { name: 'Search dishes' });
  await search.fill('CHICK');
  // Two by name, and the risotto by an ingredient: its chicken stock (design section 5,
  // Search by ingredient).
  await expect(page.getByText('3 dishes', { exact: true })).toBeVisible();
  expect((await dishNames(page)).sort()).toEqual([
    'Chicken makhani',
    'Classic risotto',
    'Grilled chicken thighs',
  ]);

  // Search and sort survive opening a dish and coming back.
  await page.getByRole('link', { name: 'Chicken makhani' }).click();
  await expect(page.getByRole('heading', { name: 'Chicken makhani', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(search).toHaveValue('CHICK');
  await expect(sort).toHaveValue('recent');

  await search.fill('zzz');
  await expect(page.getByRole('heading', { name: 'No dishes match “zzz”' })).toBeVisible();
  await page.getByRole('link', { name: 'New dish “zzz”' }).click();
  await expect(page.getByLabel('Name')).toHaveValue('zzz');
});

test('the Shrimp tacos page shows the split verdict and the comments', async ({
  page,
}, testInfo) => {
  await start(page);
  await page.getByRole('link', { name: 'Shrimp tacos' }).click();
  await expect(page.getByRole('heading', { name: 'Shrimp tacos', level: 1 })).toBeVisible();

  const summary = page.getByLabel('Summary');
  await expect(summary.getByLabel('Average 4.0 out of 5, 3 ratings')).toBeVisible();
  await expect(summary.getByText('Cooked 1×')).toBeVisible();
  await expect(summary.getByText(/^Last cooked [A-Z][a-z]{2} \d{1,2}, \d{4}$/)).toBeVisible();

  const people = page.getByRole('list', { name: 'Average by person' });
  await expect(people).toContainText('Penny');
  const rows = await people.getByRole('listitem').allInnerTexts();
  expect(rows.map((r) => r.replace(/\s+/g, ' ').trim())).toEqual([
    // The text as drawn: a name here is in capitals (design section 8), so any case.
    expect.stringMatching(/Penny.*5\.0/i),
    expect.stringMatching(/Theo.*5\.0/i),
    expect.stringMatching(/Hana.*2\.0/i),
  ]);

  await expect(page.getByText('Salt, Fat, Acid, Heat')).toBeVisible();
  await expect(page.getByText('page 312')).toBeVisible();

  // The one time it was cooked is Last time, in full (design 6.5).
  const last = page.getByRole('group', { name: 'Last time' });
  await expect(last.getByText('“Too spicy for me”')).toBeVisible();
  await expect(last.getByText('“Crispy, perfect”')).toBeVisible();
  await expect(last.getByText('Made by Penny')).toBeVisible();
  await expect(last.getByRole('button', { name: /View photo 1/ })).toBeVisible();
  await expect(page.getByText('No other times yet.')).toBeVisible();

  await look(page, testInfo.outputPath('dish-page.png'));

  // A cook's date opens the page at that cook.
  await last.getByRole('link', { name: /\d{4}/ }).first().click();
  await expect(page).toHaveURL(/\/dishes\/d-tacos\?cook=c-05$/);
  await expect(page.getByRole('group', { name: 'This cook' })).toContainText('Too spicy for me');
});

test('the dish page shows source, notes and recipe as written', async ({ page }, testInfo) => {
  await start(page, '/dishes/d-cheesecake');
  const link = page.getByRole('link', { name: /smittenkitchen\.com/ });
  await expect(link).toHaveAttribute(
    'href',
    'https://smittenkitchen.com/2010/04/new-york-cheesecake/',
  );
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(page.getByText(/^Scale down by 80%/)).toBeVisible();

  await page.goto('/dishes/d-chicken');
  const recipe = page.getByText(/^Marinate 2 lb/);
  await expect(recipe).toBeVisible();
  // Line breaks are kept.
  expect(await recipe.innerText()).toContain('\n');
  await look(page, testInfo.outputPath('dish-page-recipe.png'));

  // Cooked twice: the newest is Last time, and the "needed more salt" comment is under Earlier.
  await page.goto('/dishes/d-risotto');
  await expect(page.getByRole('group', { name: 'Last time' })).toContainText('Used homemade stock');
  const earlier = page.getByRole('list', { name: 'Earlier' });
  await expect(earlier.locator(':scope > li')).toHaveCount(1);
  await expect(earlier.locator(':scope > li').first()).toContainText('Needed more salt');
  await expect(page.getByLabel('Summary')).toContainText('Cooked 2×');
  await look(page, testInfo.outputPath('dish-page-risotto.png'));

  await page.goto('/dishes/d-lemon-pasta');
  await expect(page.getByText('Never cooked')).toBeVisible();
  await expect(page.getByText(/^Nothing yet./)).toBeVisible();
  await look(page, testInfo.outputPath('dish-page-never-cooked.png'));
});

test("a dish from a website shows the site's icon on its card and by its link", async ({
  page,
}, testInfo) => {
  // The fake hotlinks the real sites' icons; the server stores canned ones.
  test.skip(process.env.E2E_API === 'fake', 'the fake hotlinks icons from the internet');
  const loaded = (img: Locator) =>
    expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth));

  await start(page);
  const card = (name: string) => page.getByRole('article').filter({ hasText: name });
  const badge = card('New York cheesecake').locator('.cp-site-icon--badge img');
  await expect(badge).toBeVisible();
  await loaded(badge).toBeGreaterThan(0);
  // Not linked to a website: no badge.
  await expect(card('Hamburgers').locator('.cp-site-icon')).toHaveCount(0);
  await look(page, testInfo.outputPath('dishes-site-badges.png'));

  // On the dish page it takes the place of the link icon.
  await page.goto('/dishes/d-risotto');
  const source = page.getByRole('link', { name: /seriouseats\.com/ }).locator('..');
  const icon = source.locator('img.cp-site-icon');
  await expect(icon).toBeVisible();
  await expect(icon).toHaveAttribute('alt', '');
  await loaded(icon).toBeGreaterThan(0);

  // A dish with no link has no Source line at all, so no icon.
  await page.goto('/dishes/d-burgers');
  await expect(page.locator('.cp-site-icon')).toHaveCount(0);
});

test('create a dish with only a name; a duplicate name is refused', async ({ page }, testInfo) => {
  await start(page);
  await page.getByRole('link', { name: 'New dish' }).first().click();
  await expect(page).toHaveURL(/\/dishes\/new$/);

  // Name is required.
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Give the dish a name.')).toBeVisible();

  await page.getByLabel('Name').fill('  ravioli ');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('There is already a dish called “ravioli”.')).toBeVisible();
  await expect(page).toHaveURL(/\/dishes\/new$/);
  await look(page, testInfo.outputPath('dish-form-error.png'));

  await page.getByLabel('Name').fill('Pad thai');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pad thai', level: 1 })).toBeVisible();
  // A new dish's own page (any id; ids differ between the fake and the server).
  await expect(page).toHaveURL(/\/dishes\/(?!new$)[\w-]+$/);
  await expect(page.getByText('Never cooked')).toBeVisible();

  // The next one can be added straight from this page.
  await page.getByRole('link', { name: 'New dish' }).click();
  await expect(page).toHaveURL(/\/dishes\/new$/);
  await page.getByLabel('Name').fill('Lo mein');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lo mein', level: 1 })).toBeVisible();

  // Both are in the list, newest first.
  await visibleLink(page, 'Dishes').click();
  await expect(page.getByText('19 dishes', { exact: true })).toBeVisible();
  expect((await dishNames(page)).slice(0, 2)).toEqual(['Lo mein', 'Pad thai']);
});

test('Save and add another enters a batch from one cookbook', async ({ page }, testInfo) => {
  await start(page);
  await page.getByRole('link', { name: 'New dish' }).first().click();
  const name = page.getByLabel('Name');
  const cookbook = page.getByLabel('Cookbook');
  const pageNo = page.getByLabel('Page');
  const another = page.getByRole('button', { name: 'Save and add another' });

  // Name is still required.
  await another.click();
  await expect(page.getByText('Give the dish a name.')).toBeVisible();

  await name.fill('Pad thai');
  await cookbook.fill('Simple');
  await pageNo.fill('12');
  await page.getByLabel('Notes').fill('Double the lime.');
  await another.click();

  // A fresh form for the next dish, keeping only the cookbook.
  await expect(page.getByRole('status').filter({ hasText: 'Added Pad thai.' })).toBeVisible();
  await expect(page).toHaveURL(/\/dishes\/new$/);
  await expect(name).toHaveValue('');
  await expect(name).toBeFocused();
  await expect(cookbook).toHaveValue('Simple');
  await expect(pageNo).toHaveValue('');
  await expect(page.getByLabel('Notes')).toHaveValue('');
  await look(page, testInfo.outputPath('dish-form-batch.png'));

  // A duplicate is refused without losing the form.
  await name.fill('ravioli');
  await another.click();
  await expect(page.getByText('There is already a dish called “ravioli”.')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Added Pad thai.' })).toBeVisible();

  await name.fill('Lo mein');
  await pageNo.fill('40');
  await another.click();
  await expect(page.getByRole('status').filter({ hasText: 'Added Lo mein.' })).toBeVisible();
  await expect(name).toHaveValue('');

  // Cancel leaves; both dishes were added, with their details.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/dishes$/);
  await expect(page.getByText('19 dishes', { exact: true })).toBeVisible();
  expect((await dishNames(page)).slice(0, 2)).toEqual(['Lo mein', 'Pad thai']);
  await page.getByRole('link', { name: 'Pad thai' }).click();
  await expect(page.getByText('Double the lime.')).toBeVisible();
  await expect(page.getByText(/Simple/)).toBeVisible();
});

test('the "See it" link opens the dish just added', async ({ page }) => {
  await start(page, '/dishes/new');
  await page.getByLabel('Name').fill('Pad thai');
  await page.getByRole('button', { name: 'Save and add another' }).click();
  await page.getByRole('link', { name: 'See it' }).click();
  await expect(page.getByRole('heading', { name: 'Pad thai', level: 1 })).toBeVisible();
});

test('editing a dish has no Save and add another', async ({ page }) => {
  await start(page, '/dishes/d-lemon-pasta/edit');
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save and add another' })).toHaveCount(0);
});

test('a link that is not a web address is refused at the link field', async ({ page }) => {
  await start(page, '/dishes/new');
  const link = page.getByRole('textbox', { name: 'Link' });
  await page.getByLabel('Name').fill('Pad thai');
  await link.fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('A link has to start with http:// or https://.');
  // Save is below the fold on a phone, so the form moves to the field to fix.
  await expect(link).toBeFocused();
  await expect(page.getByRole('alert')).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'New dish', level: 1 })).toBeVisible();

  // Typing in the field clears the message; a web address saves.
  await link.fill('https://example.com/pad-thai');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pad thai', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: /example\.com/ })).toHaveAttribute(
    'href',
    'https://example.com/pad-thai',
  );
});

/** Replace a field's text by pasting from the clipboard, as a person does. */
async function paste(page: Page, field: Locator, text: string) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await field.click();
  await field.press('ControlOrMeta+a');
  await field.press('ControlOrMeta+v');
  await expect(field).toHaveValue(text);
}

test('pasting a recipe link imports its title and photo', async ({ page }, testInfo) => {
  await start(page, '/dishes/new');
  const link = page.getByRole('textbox', { name: 'Link' });
  const name = page.getByLabel('Name');
  const removePhoto = page.getByRole('button', { name: 'Remove photo' });

  // Pasting imports both, without asking and without leaving the field.
  await paste(page, link, 'https://smittenkitchen.com/2010/04/new-york-cheesecake/');
  await expect(name).toHaveValue('New York cheesecake');
  await expect(page.getByRole('img', { name: 'The dish photo' })).toBeVisible();
  await expect(removePhoto).toBeVisible();
  await expect(page.getByText(/Imported the title, photo and recipe/)).toBeVisible();
  await expect(link).toBeFocused();
  await look(page, testInfo.outputPath('dish-form-imported.png'));

  // Another link replaces what the first one imported.
  await paste(page, link, 'https://www.seriouseats.com/classic-risotto-recipe-8347844');
  await expect(name).toHaveValue('Classic Risotto');

  // A name the person typed is kept.
  await name.fill('Mini cheesecake');
  await paste(page, link, 'https://smittenkitchen.com/2010/04/new-york-cheesecake/');
  await expect(page.getByText(/Imported the title, photo and recipe/)).toBeVisible();
  await expect(name).toHaveValue('Mini cheesecake');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mini cheesecake', level: 1 })).toBeVisible();
  // The fake shows the recipe page's image; the server stores its own copy.
  await expect(page.locator('main img').first()).toHaveAttribute(
    'src',
    /Baked_cheesecake_with_raspberries_and_blueberries\.jpg|^\/photos\//,
  );

  // Typing a link and leaving the field imports too; a removed photo stays removed
  // until another link is entered.
  await page.goto('/dishes/new');
  await link.fill('https://smittenkitchen.com/2010/04/new-york-cheesecake/');
  await link.blur();
  await expect(name).toHaveValue('New York cheesecake');
  await removePhoto.click();
  await expect(removePhoto).toHaveCount(0);

  // An unknown page imports nothing and says nothing alarming.
  await page.goto('/dishes/new');
  await paste(page, link, 'https://example.com/not-a-recipe');
  await page.waitForTimeout(500);
  await expect(name).toHaveValue('');
  await expect(removePhoto).toHaveCount(0);
});

test('a link shared to the form is imported on opening', async ({ page }, testInfo) => {
  // What the Apple Shortcut opens (design 6.6, From the share sheet).
  const shared = `Look at this! ${CHEESECAKE}`;
  await start(page, `/dishes/new?link=${encodeURIComponent(shared)}`);
  await expect(page.getByRole('textbox', { name: 'Link' })).toHaveValue(CHEESECAKE);
  await expect(page.getByLabel('Name')).toHaveValue('New York cheesecake');
  await expect(page.getByText(/Imported the title, photo and recipe/)).toBeVisible();
  await expect(page.getByRole('img', { name: 'The dish photo' })).toBeVisible();
  await look(page, testInfo.outputPath('dish-form-shared.png'));

  // Nothing is saved until Save; "Save and add another" clears the shared link.
  // (The dev data already has a New York cheesecake, so this one gets its own name.)
  await page.getByLabel('Name').fill('Mini cheesecake');
  await page.getByRole('button', { name: 'Save and add another' }).click();
  await expect(page.getByRole('link', { name: 'See it' })).toBeVisible();
  await expect(page).toHaveURL(/\/dishes\/new$/);
  await expect(page.getByRole('textbox', { name: 'Link' })).toHaveValue('');
  await expect(page.getByLabel('Name')).toHaveValue('');
});

test('a link never replaces a photo the person chose', async ({ page }) => {
  // Ravioli has its own photo.
  await start(page, '/dishes/d-ravioli/edit');
  const link = page.getByRole('textbox', { name: 'Link' });
  const before = await page.getByRole('img', { name: 'The dish photo' }).getAttribute('src');
  await paste(page, link, 'https://smittenkitchen.com/2010/04/new-york-cheesecake/');
  await expect(page.getByText(/Imported the title, photo and recipe/)).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveValue('Ravioli');
  await expect(page.getByRole('img', { name: 'The dish photo' })).toHaveAttribute('src', before!);
});

const CHEESECAKE = 'https://smittenkitchen.com/2010/04/new-york-cheesecake/';
test('the dish page sets a structured recipe out as lists', async ({ page }, testInfo) => {
  await start(page, '/dishes/d-cheesecake/edit');
  await page
    .getByRole('textbox', { name: 'Recipe' })
    .fill(
      'Makes 1 cheesecake\n\nIngredients\n- 2 pounds cream cheese\n- 4 eggs\n\nSteps\nCrust\n1. Press the crumbs into the pan.\nFilling\n2. Beat the cream cheese.\n3. Bake in a water bath.',
    );
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/dishes\/d-cheesecake$/);

  const main = page.getByRole('main');
  await expect(main.getByText('Makes 1 cheesecake')).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Ingredients' })).toBeVisible();
  await expect(main.getByRole('listitem').filter({ hasText: '4 eggs' })).toHaveText('4 eggs');
  await expect(main.getByRole('heading', { name: 'Filling' })).toBeVisible();
  // Steps are numbered straight through the sections.
  const bake = main.getByRole('listitem').filter({ hasText: 'Bake in a water bath.' });
  await expect(bake).toHaveText('Bake in a water bath.');
  await expect(bake).toHaveAttribute('value', '3');
  await look(page, testInfo.outputPath('dish-page-structured-recipe.png'));
});

const RISOTTO = 'https://www.seriouseats.com/classic-risotto-recipe-8347844';
const GALETTE = 'https://smittenkitchen.com/2013/08/burst-tomato-galette-with-corn-and-zucchini/';

test('pasting a recipe link fills in its recipe', async ({ page }, testInfo) => {
  await start(page, '/dishes/new');
  const link = page.getByRole('textbox', { name: 'Link' });
  const recipe = page.getByRole('textbox', { name: 'Recipe' });

  // Yield, ingredients, and steps with the page's sections, as plain text.
  await paste(page, link, CHEESECAKE);
  await expect(recipe).toHaveValue(
    /^Makes 1 10-inch cheesecake\n\nIngredients\n- 1 1\/2 cups graham cracker crumbs\n/,
  );
  await expect(recipe).toHaveValue(/\n\nSteps\nCrust\n1\. Mix .*\n\nFilling\n3\. Beat /s);
  await expect(page.getByText(/Imported the title, photo and recipe/)).toBeVisible();
  await look(page, testInfo.outputPath('dish-form-recipe.png'));

  // Another link replaces the imported recipe; a page without one clears it.
  await paste(page, link, RISOTTO);
  await expect(recipe).toHaveValue(/^Serves 4\n\nIngredients\n- 6 cups chicken stock\n/);
  await paste(page, link, GALETTE);
  await expect(
    page.getByText('Imported the title from the recipe page. Change it as you like.'),
  ).toBeVisible();
  await expect(recipe).toHaveValue('');

  // Recipe text the person wrote, or an import they edited, is kept.
  await recipe.fill('Halve it for two.');
  await paste(page, link, CHEESECAKE);
  await expect(page.getByText(/Imported the title, photo and recipe/)).toBeVisible();
  await expect(recipe).toHaveValue('Halve it for two.');
  await recipe.fill('');
  await paste(page, link, RISOTTO);
  await expect(recipe).toHaveValue(/^Serves 4\n/);
  await recipe.fill(`${await recipe.inputValue()}\n6. Rest for 2 minutes.`);
  await paste(page, link, CHEESECAKE);
  await expect(page.getByText(/Imported the title, photo and recipe/)).toBeVisible();
  await expect(recipe).toHaveValue(/^Serves 4\n.*\n6\. Rest for 2 minutes\.$/s);

  // Saved, the dish page sets it out for reading: yield, ingredients, numbered steps.
  await page.getByLabel('Name').fill('Risotto for a crowd');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Risotto for a crowd', level: 1 })).toBeVisible();
  const main = page.getByRole('main');
  await expect(main.getByText('Serves 4', { exact: true })).toBeVisible();
  await expect(main.getByRole('listitem').filter({ hasText: '6 cups chicken stock' })).toHaveText(
    '6 cups chicken stock',
  );
  const first = main.getByRole('listitem').filter({ hasText: 'Warm the stock in a saucepan.' });
  await expect(first).toHaveAttribute('value', '1');
  await expect(
    main.getByRole('listitem').filter({ hasText: 'Rest for 2 minutes.' }),
  ).toHaveAttribute('value', '6');
  await look(page, testInfo.outputPath('dish-page-imported-recipe.png'));
});

test("an imported recipe keeps its page's other properties, and only its details once the text is emptied", async ({
  page,
}) => {
  test.skip(process.env.E2E_API === 'fake', 'reads the stored recipe from the server');
  const storedRecipe = async () => {
    const id = /\/dishes\/([^/?]+)/.exec(page.url())![1]!;
    const res = await page.request.get(`/api/dishes/${id}`);
    return ((await res.json()) as { recipe: Record<string, unknown> | null }).recipe;
  };
  await start(page, '/dishes/new');
  const recipe = page.getByRole('textbox', { name: 'Recipe' });
  await paste(page, page.getByRole('textbox', { name: 'Link' }), RISOTTO);
  await expect(recipe).toHaveValue(/^Serves 4\n/);
  // Editing the text keeps them (design section 5, Recipes).
  await recipe.fill(`${await recipe.inputValue()}\n6. Rest for 2 minutes.`);
  await page.getByLabel('Name').fill('Risotto for two');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Risotto for two', level: 1 })).toBeVisible();
  const saved = await storedRecipe();
  expect(saved).toMatchObject({
    name: 'Classic Risotto',
    prepTime: 'PT10M',
    nutrition: { calories: '520 kcal' },
    author: { '@type': 'Person', name: 'A. Cook' },
  });
  expect(saved).not.toHaveProperty('review');
  expect(JSON.stringify(saved)).toContain('Rest for 2 minutes.');
  // Its details are shown (design section 5, Dish details); nothing else of them is.
  await expect(page.getByText('By A. Cook')).toBeVisible();
  await expect(page.locator('.cp-recipe-yield')).toContainText('40 min · 10 min hands-on');
  await expect(page.getByText('520 kcal')).toHaveCount(0);

  // A recipe emptied and typed again is a new one: the details stay with the
  // dish, and the page's other properties go.
  await page.getByRole('link', { name: 'Edit', exact: true }).first().click();
  await recipe.fill('');
  await recipe.fill('Stir until creamy.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Risotto for two', level: 1 })).toBeVisible();
  const retyped = await storedRecipe();
  expect(retyped).toMatchObject({
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    recipeInstructions: 'Stir until creamy.',
    recipeCuisine: 'Italian',
    prepTime: 'PT10M',
    cookTime: 'PT30M',
    author: { '@type': 'Person', name: 'A. Cook' },
  });
  for (const gone of ['name', 'nutrition', 'aggregateRating', 'recipeIngredient']) {
    expect(retyped).not.toHaveProperty(gone);
  }
  await expect(page.getByText('By A. Cook')).toBeVisible();
});

test('a link never replaces recipe text the dish already has', async ({ page }) => {
  await start(page, '/dishes/d-chicken/edit');
  const recipe = page.getByRole('textbox', { name: 'Recipe' });
  const before = await recipe.inputValue();
  expect(before).toMatch(/^Marinate 2 lb/);
  await paste(page, page.getByRole('textbox', { name: 'Link' }), CHEESECAKE);
  await expect(page.getByText(/Imported the title, photo and recipe/)).toBeVisible();
  await expect(recipe).toHaveValue(before);
});

test('upload, replace and remove a dish photo', async ({ page }) => {
  await start(page, '/dishes/new');
  await page.getByLabel('Name').fill('Toast');
  await page.getByLabel('Add photo').setInputFiles({
    name: 'toast.png',
    mimeType: 'image/png',
    buffer: await makePng(page),
  });
  await expect(page.getByRole('img', { name: 'The dish photo' })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Toast', level: 1 })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Toast' })).toHaveAttribute(
    'src',
    /^(blob:|\/photos\/)/,
  );

  // Cancel keeps the photo; Remove then Save takes it away.
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.getByLabel('Add photo')).toBeAttached();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('img', { name: 'Toast' })).toBeVisible();

  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Toast', level: 1 })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Toast' })).toHaveCount(0);
});

test('edit and rename a dish; Cancel changes nothing', async ({ page }, testInfo) => {
  await start(page);
  await page.getByRole('link', { name: 'Shrimp tacos' }).click();
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await expect(page).toHaveURL(/\/dishes\/d-tacos\/edit$/);
  await expect(page.getByLabel('Name')).toHaveValue('Shrimp tacos');
  await expect(page.getByLabel('Cookbook')).toHaveValue('Salt, Fat, Acid, Heat');
  await expect(page.getByLabel('Page')).toHaveValue('312');
  // A cooked dish can be renamed but never deleted.
  await expect(page.getByRole('button', { name: /Delete/ })).toHaveCount(0);
  await look(page, testInfo.outputPath('dish-form-edit.png'));

  await page.getByLabel('Name').fill('Something else');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Shrimp tacos', level: 1 })).toBeVisible();

  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Name').fill('Baja shrimp tacos');
  await page.getByLabel('Notes').fill('Halve the chipotle.\nWarm the tortillas.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/dishes\/d-tacos$/);
  await expect(page.getByRole('heading', { name: 'Baja shrimp tacos', level: 1 })).toBeVisible();
  await expect(page.getByText(/^Halve the chipotle\./)).toBeVisible();

  // Save stepped back to the dish page rather than stacking another copy of it.
  await page.goBack();
  await expect(page).toHaveURL(/\/dishes$/);
  await expect(page.getByRole('link', { name: 'Baja shrimp tacos' })).toBeVisible();
});

test('a never-cooked dish can be deleted; a cooked one cannot', async ({ page }) => {
  await start(page, '/dishes/d-risotto/edit');
  await expect(page.getByLabel('Name')).toHaveValue('Classic risotto');
  await expect(page.getByRole('button', { name: /Delete/ })).toHaveCount(0);

  await page.goto('/dishes');
  await page.getByRole('link', { name: 'Lemon pasta' }).click();
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Delete dish' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete Lemon pasta?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Delete' }).click();

  await expect(page).toHaveURL(/\/dishes$/);
  await expect(page.getByText('16 dishes', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lemon pasta' })).toHaveCount(0);
});

test('a cooked dish can be archived and restored, keeping its history', async ({
  page,
}, testInfo) => {
  await start(page, '/dishes/d-tacos/edit');
  await expect(page.getByLabel('Name')).toHaveValue('Shrimp tacos');
  await page.getByRole('button', { name: 'Archive dish' }).click();
  const dialog = page.getByRole('dialog', { name: 'Archive Shrimp tacos?' });
  await expect(dialog).toContainText('restore it from Archived dishes');
  await dialog.getByRole('button', { name: 'Archive' }).click();

  // Back on the dish page, which says so; its history is still there.
  await expect(page).toHaveURL(/\/dishes\/d-tacos$/);
  await expect(page.getByText('Archived', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Schedule' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Last time' })).toBeVisible();
  await look(page, testInfo.outputPath('dish-archived.png'));

  // Out of the list, in the Archived view.
  await page.getByRole('link', { name: 'Dishes', exact: true }).first().click();
  await expect(page.getByRole('link', { name: 'Shrimp tacos' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Archived dishes (1)' }).click();
  await expect(page.getByRole('heading', { name: 'Archived dishes', level: 1 })).toBeVisible();
  await expect(page.getByText('1 dish', { exact: true })).toBeVisible();
  await look(page, testInfo.outputPath('dishes-archived.png'));

  // Restore from its page.
  await page.getByRole('link', { name: 'Shrimp tacos' }).click();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByRole('button', { name: 'Schedule' })).toBeVisible();
  await expect(page.getByText('Archived', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Dishes', exact: true }).first().click();
  await expect(page.getByRole('link', { name: 'Shrimp tacos' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Archived dishes/ })).toHaveCount(0);
});

test('schedule a dish from its page', async ({ page }, testInfo) => {
  await start(page, '/dishes/d-tacos');
  const today = await page.evaluate(() =>
    new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(
      new Date(),
    ),
  );
  await page.getByRole('button', { name: 'Schedule' }).click();
  const dialog = page.getByRole('dialog', { name: 'Schedule Shrimp tacos' });
  const days = dialog.getByRole('list', { name: 'The next two weeks' });
  await expect(days.getByRole('listitem')).toHaveCount(14);
  // Today shows what is already planned.
  await expect(days.getByRole('listitem').first()).toContainText('Black bean soup');
  await look(page, testInfo.outputPath('schedule.png'));

  // Tomorrow (Hamburgers only) gets Shrimp tacos.
  await days.getByRole('button', { name: /Tomorrow/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Added to' })).toBeVisible();
  await look(page, testInfo.outputPath('scheduled.png'));

  // It is now on the Plan for tomorrow, and that day can't take it twice.
  await page.getByRole('button', { name: 'Schedule' }).click();
  await expect(days.getByRole('button', { name: /Tomorrow/ })).toBeDisabled();
  await expect(days.getByRole('button', { name: /Tomorrow/ })).toContainText('Already planned');

  // Any later date works too.
  await dialog.getByRole('button', { name: 'Pick another date' }).click();
  const later = new Date(`${today}T00:00:00Z`);
  later.setUTCDate(later.getUTCDate() + 30);
  await dialog.getByLabel('Another date').fill(later.toISOString().slice(0, 10));
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole('link', { name: 'See the plan' }).click();
  const tomorrow = new Date(`${today}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  await expect(page.locator(`[data-date="${tomorrow.toISOString().slice(0, 10)}"]`)).toContainText(
    'Shrimp tacos',
  );
});

// --- Dish details (design section 5, Dish details; 6.5 and 6.6) ---

/** What the dish is, above its name: "Main · Italian" (design 6.5). */
const whatItIs = (page: Page) => page.locator('.cp-page-header__eyebrow');

test('details are worked out from the name, shown on the dish page and changed on the form', async ({
  page,
}, testInfo) => {
  await start(page, '/dishes/new');
  await page.getByLabel('Name').fill('Mashed potatoes');
  // Tucked under one line, which says what the app worked out.
  const details = page.getByRole('button', { name: /^Details/ });
  await expect(details).toContainText('Side');
  await details.click();
  await expect(page.getByLabel('Course')).toHaveValue('Side');
  await expect(page.getByText('Suggested from the name. Change it if it is wrong.')).toBeVisible();
  await look(page, testInfo.outputPath('dish-form-details.png'));
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  // Nothing was changed, so nothing is stored: the page shows the worked-out course.
  await expect(page.getByRole('heading', { level: 1, name: 'Mashed potatoes' })).toBeVisible();
  await expect(whatItIs(page)).toHaveText('Side');

  // Set some by hand. A time that cannot be read is said at its field.
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: /^Details/ }).click();
  await page.getByLabel('Cuisine').fill('American, french');
  // A diet is a tag, not a detail: it is under the Tags line (design section 5, Tags, Diet).
  await expect(page.getByRole('button', { name: 'Vegetarian', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /^Tags/ }).click();
  await page.getByRole('button', { name: 'Vegetarian', exact: true }).click();
  await page.getByLabel('Total time').fill('soon');
  await page.getByLabel('Hands-on time').fill('10');
  await page.getByLabel('Author').fill('Grandma');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Write a time like 45 min or 1 hr 30 min.')).toBeVisible();
  await expect(page.getByLabel('Total time')).toBeFocused();
  await page.getByLabel('Total time').fill('1h30');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  // Each where it is used: what it is above the name, the times in a line, the author in Source.
  await expect(whatItIs(page)).toHaveText('Side · American · French');
  await expect(page.getByRole('list', { name: 'Tags' }).getByRole('listitem')).toHaveText([
    'Vegetables',
    'Vegetarian',
  ]);
  await expect(page.getByText('1 hr 30 min · 10 min hands-on')).toBeVisible();
  await expect(page.getByText('By Grandma')).toBeVisible();
  // Details alone are not a recipe: nothing to keep the screen on for.
  await expect(page.getByRole('button', { name: 'Keep screen on' })).toHaveCount(0);
  await look(page, testInfo.outputPath('dish-page-details.png'));

  // "None" for the course stops the app working one out; what was set is still there.
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: /^Details/ }).click();
  await expect(page.getByLabel('Total time')).toHaveValue('1 hr 30 min');
  await page.getByLabel('Course').selectOption('None');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('1 hr 30 min · 10 min hands-on')).toBeVisible();
  await expect(whatItIs(page)).toHaveText('American · French');
});

test('a pasted link fills in the details its page gives', async ({ page }, testInfo) => {
  await start(page, '/dishes/new');
  const link = page.getByRole('textbox', { name: 'Link' });
  await paste(page, link, 'https://www.seriouseats.com/classic-risotto-recipe-8347844');
  await expect(page.getByText(/Imported the title, photo, recipe and details/)).toBeVisible();
  await page.getByRole('button', { name: /^Details/ }).click();
  await expect(page.getByLabel('Course')).toHaveValue('Main');
  await expect(page.getByLabel('Cuisine')).toHaveValue('Italian');
  await expect(page.getByLabel('Total time')).toHaveValue('40 min');
  await expect(page.getByLabel('Hands-on time')).toHaveValue('10 min');
  await expect(page.getByLabel('Author')).toHaveValue('A. Cook');

  // A page without them takes them away again; what the person set stays.
  await page.getByLabel('Author').fill('Us');
  await paste(page, link, 'https://smittenkitchen.com/2010/04/new-york-cheesecake/');
  await expect(page.getByText(/Imported the title, photo and recipe/)).toBeVisible();
  await expect(page.getByLabel('Total time')).toHaveValue('');
  await expect(page.getByLabel('Author')).toHaveValue('Us');
  await expect(page.getByLabel('Course')).toHaveValue('Dessert');

  await paste(page, link, 'https://www.seriouseats.com/classic-risotto-recipe-8347844');
  await expect(page.getByLabel('Total time')).toHaveValue('40 min');
  // The sample data already has a Classic risotto.
  await page.getByLabel('Name').fill('Weeknight risotto');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Weeknight risotto' })).toBeVisible();
  // The times are read with the servings, after the multiple.
  await expect(page.locator('.cp-recipe-yield')).toContainText('40 min · 10 min hands-on');
  await expect(whatItIs(page)).toHaveText('Main · Italian');
  await expect(page.getByText('By Us')).toBeVisible();
  await look(page, testInfo.outputPath('dish-page-recipe-details.png'));
});

/** Smitten Kitchen's three-bean chili, as copied from its page (shortened; design section 5, Pasted recipe text). */
const PASTED_CHILI = [
  'Three-Bean Chili',
  '',
  'Yield: About 9 cups chili; 8 smaller servings or 4 to 6 large ones',
  '',
  '1 tablespoon olive oil',
  '1 medium onion, chopped small',
  '3 cloves garlic, minced',
  '1 12-ounce bottle beer',
  '3 1/2 to 4 cups water',
  '',
  'To serve: Lime wedges, sour cream, diced white onion, cilantro',
  '',
  'Heat oil in the bottom of a medium-sized heavy pot. Once warm, add onion and cook for 5 minutes.',
  '',
  'Add the beer and water, then simmer gently for 2 1/2 to 3 hours, until the beans are tender.',
  '',
  'Notes:',
  'Beer: Use whatever type you’d like here. I used Dos Equis.',
].join('\n');

/** Pastes text into an empty field, as from the clipboard. */
async function pasteInto(page: Page, field: Locator, text: string) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await field.click();
  await field.press('ControlOrMeta+v');
}

test('pasted recipe text is read into the recipe layout, with Undo', async ({ page }, testInfo) => {
  await start(page, '/dishes/new');
  const name = page.getByLabel('Name');
  const recipe = page.getByRole('textbox', { name: 'Recipe' });

  await pasteInto(page, recipe, PASTED_CHILI);
  await expect(recipe).toHaveValue(
    /^Makes About 9 cups chili; 8 smaller servings or 4 to 6 large ones\n\nIngredients\n- 1 tablespoon olive oil\n/,
  );
  await expect(recipe).toHaveValue(
    /\n- To serve: Lime wedges, .*\n\nSteps\n1\. Heat oil .*\n2\. Add the beer/s,
  );
  await expect(recipe).not.toHaveValue(/Dos Equis/);
  // The title becomes the name of a dish that has none.
  await expect(name).toHaveValue('Three-Bean Chili');
  await expect(page.getByRole('status').filter({ hasText: 'Read as a recipe' })).toHaveText(
    /Read as a recipe: 6 ingredients, 2 steps and the name\./,
  );
  // Nothing pasted goes unseen: the lines left out open in full.
  const leftOut = page.getByRole('button', { name: /^Left out: “Notes:” and 1 more line/ });
  await leftOut.click();
  await expect(
    page.getByText('Beer: Use whatever type you’d like here. I used Dos Equis.'),
  ).toBeVisible();
  await look(page, testInfo.outputPath('dish-form-pasted.png'));

  // Undo puts back the text exactly as pasted, and takes back the name.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(recipe).toHaveValue(PASTED_CHILI);
  await expect(name).toHaveValue('');
  await expect(page.getByText(/Read as a recipe:/)).toHaveCount(0);

  // Pasted over all of the box, it is read again; saved, the dish page sets it out as lists.
  await recipe.press('ControlOrMeta+a');
  await recipe.press('ControlOrMeta+v');
  await expect(recipe).toHaveValue(/^Makes About 9 cups/);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/dishes\/(?!new)[^/]+$/);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Three-Bean Chili' })).toBeVisible();
  await expect(
    main.getByRole('listitem').filter({ hasText: '3 cloves garlic, minced' }),
  ).toHaveText('3 cloves garlic, minced');
  await expect(main.getByText(/Dos Equis/)).toHaveCount(0);
});

test('a paste into a recipe that is there is editing, and is not read', async ({ page }) => {
  await start(page, '/dishes/new');
  const recipe = page.getByRole('textbox', { name: 'Recipe' });
  await recipe.fill('Serves 2\n\n');
  await pasteInto(page, recipe, PASTED_CHILI);
  await expect(recipe).toHaveValue(`Serves 2\n\n${PASTED_CHILI}`);
  await expect(page.getByText(/Read as a recipe:/)).toHaveCount(0);
});

test('a recipe stored as plain text can be read as a recipe from its form', async ({ page }) => {
  await start(page, '/dishes/new');
  await page.getByLabel('Name').fill('Cranberry sauce');
  // Typed, not pasted, and not in the layout: stored as plain text.
  await page
    .getByRole('textbox', { name: 'Recipe' })
    .fill(
      '1 lb cranberries\n1 orange, zested\n1 cinnamon stick\n\nStick it all in a pot and simmer until it pops.',
    );
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/dishes\/(?!new)[^/]+$/);
  await expect(page.getByRole('main').getByRole('heading', { name: 'Ingredients' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  const recipe = page.getByRole('textbox', { name: 'Recipe' });
  await page.getByRole('button', { name: 'Read as a recipe' }).click();
  await expect(recipe).toHaveValue(
    'Ingredients\n- 1 lb cranberries\n- 1 orange, zested\n- 1 cinnamon stick\n\nSteps\n1. Stick it all in a pot and simmer until it pops.',
  );
  await expect(page.getByText(/Read as a recipe: 3 ingredients and 1 step\./)).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Ingredients' })).toBeVisible();
  await expect(main.getByRole('listitem').filter({ hasText: '1 lb cranberries' })).toBeVisible();
});

test('Re-fetch recipe puts the page’s recipe back over an edited one, with Undo', async ({
  page,
}, testInfo) => {
  await start(page, '/dishes/d-risotto/edit');
  const recipe = page.getByRole('textbox', { name: 'Recipe' });
  const name = page.getByLabel('Name');
  await name.fill('Our risotto');
  await recipe.fill('Ingredients\n- 1 onion');
  const refetch = page.getByRole('button', { name: 'Re-fetch recipe' });
  await refetch.click();
  await expect(page.getByText('Recipe re-fetched. Save to keep it.')).toBeVisible();
  await expect(recipe).not.toHaveValue('Ingredients\n- 1 onion');
  await expect(recipe).toHaveValue(/Steps\n/);
  await expect(name).toHaveValue('Our risotto');
  await page.screenshot({ path: testInfo.outputPath('refetched.png') });
  const fetched = await recipe.inputValue();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(recipe).toHaveValue('Ingredients\n- 1 onion');
  await refetch.click();
  await expect(recipe).toHaveValue(fetched);
  await refetch.click();
  await expect(page.getByText('The recipe is already the same as on the page.')).toBeVisible();

  // Another page, which cannot be read: nothing changes.
  await page.getByLabel('Link', { exact: true }).fill('https://nowhere.example/risotto');
  await refetch.click();
  await expect(page.getByText('The page could not be read, so nothing was changed.')).toBeVisible();
  await expect(recipe).toHaveValue(fetched);
  // Without a link there is nothing to read again.
  await page.getByLabel('Link', { exact: true }).fill('');
  await expect(refetch).toHaveCount(0);
});
