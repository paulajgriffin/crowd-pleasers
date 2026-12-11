/**
 * Tags (design section 5, Tags): on the dish page and the form (6.5, 6.6), the
 * Dishes list's search and filter (6.4), and the household's list (6.7).
 */
import { expect, test, type Page } from './fixtures';

async function start(page: Page, path: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Penny' }).click();
  await expect(page.getByRole('button', { name: /You are Penny/ })).toBeVisible();
  await page.goto(path);
}

/** Check for sideways scroll, let remote photos arrive, and take a full-page screenshot. */
async function look(page: Page, path: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
  await page.screenshot({ path, fullPage: true });
}

const dishTags = (page: Page) => page.getByRole('list', { name: 'Tags' }).getByRole('listitem');
const tagsLine = (page: Page) => page.getByRole('button', { name: /^Tags/ });
const chip = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dishNames = (page: Page) =>
  page.getByRole('main').getByRole('heading', { level: 3 }).allInnerTexts();

test('a dish page shows its tags, and the form changes them', async ({ page }, testInfo) => {
  await start(page, '/dishes/d-soup');
  await expect(dishTags(page)).toHaveText([
    'Beans and lentils',
    'Soup or stew',
    'Freezes well',
    'Make-ahead',
  ]);
  await look(page, testInfo.outputPath('dish-page-tags.png'));

  await page.goto('/dishes/d-soup/edit');
  // One line, closed, showing them in brief; nothing is a switch until it is opened.
  await expect(tagsLine(page)).toContainText(
    'Beans and lentils · Soup or stew · Freezes well · Make-ahead',
  );
  await expect(chip(page, 'Dairy-free')).toHaveCount(0);
  await tagsLine(page).click();
  await expect(chip(page, 'Soup or stew')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Chicken')).toHaveAttribute('aria-pressed', 'false');
  await chip(page, 'Dairy-free').click();
  await chip(page, 'Make-ahead').click();
  await expect(tagsLine(page)).toContainText(
    'Beans and lentils · Soup or stew · Dairy-free · Freezes well',
  );
  await look(page, testInfo.outputPath('dish-form-tags.png'));

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dishTags(page)).toHaveText([
    'Beans and lentils',
    'Soup or stew',
    'Dairy-free',
    'Freezes well',
  ]);
});

test('editing a dish never changes its tags unless a switch is pressed', async ({ page }) => {
  await start(page, '/dishes/d-soup/edit');
  await page.getByLabel('Name').fill('Beef and barley bake');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Beef and barley bake', level: 1 })).toBeVisible();
  await expect(dishTags(page)).toHaveText([
    'Beans and lentils',
    'Soup or stew',
    'Freezes well',
    'Make-ahead',
  ]);
});

test('a new dish’s tags follow what is typed until a switch is pressed, and what shows is saved', async ({
  page,
}, testInfo) => {
  await start(page, '/dishes/new');
  await expect(tagsLine(page)).toContainText('Main ingredient, kind of dish and more');
  await page.getByLabel('Name').fill('Chicken noodle soup');
  await expect(tagsLine(page)).toContainText('Chicken · Soup or stew');

  // A time in Details makes it Quick.
  await page.getByRole('button', { name: /^Details/ }).click();
  await page.getByLabel('Total time').fill('25 min');
  await expect(tagsLine(page)).toContainText('Chicken · Soup or stew · Quick');

  await tagsLine(page).click();
  await chip(page, 'Chicken').click();
  await chip(page, "Kids' pick").click();
  await expect(tagsLine(page)).toContainText("Soup or stew · Quick · Kids' pick");
  // The name still leads the rest; the pressed switches stay as they were left.
  await page.getByLabel('Name').fill('Chicken and rice soup with pork');
  await expect(chip(page, 'Chicken')).toHaveAttribute('aria-pressed', 'false');
  await expect(chip(page, 'Soup or stew')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, "Kids' pick")).toHaveAttribute('aria-pressed', 'true');
  await look(page, testInfo.outputPath('new-dish-tags.png'));

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Chicken and rice soup with pork', level: 1 }),
  ).toBeVisible();
  await expect(dishTags(page)).toHaveText(['Soup or stew', 'Quick', "Kids' pick"]);
});

test('a dish added from the Plan by name gets its tags from the app', async ({ page }) => {
  test.skip(process.env.E2E_API === 'fake', 'adds through the server, then reads the dish');
  await start(page, '/dishes');
  const res = await page.request.post('/api/dishes', { data: { name: 'Turkey chili' } });
  const { id } = (await res.json()) as { id: string };
  await page.goto(`/dishes/${id}`);
  await expect(dishTags(page)).toHaveText(['Turkey', 'Soup or stew']);
});

test('the Dishes list finds dishes by tag, and filters by course, tag and diet', async ({
  page,
}, testInfo) => {
  await start(page, '/dishes');
  await expect(page.getByText('17 dishes', { exact: true })).toBeVisible();

  // By a tag: neither name has the word.
  const search = page.getByRole('searchbox', { name: 'Search dishes' });
  await search.fill('beef');
  await expect(page.getByText('2 dishes', { exact: true })).toBeVisible();
  expect((await dishNames(page)).sort()).toEqual(['Hamburgers', 'Pot roast']);
  // By a detail the app worked out.
  await search.fill('dessert');
  await expect(page.getByText('1 dish', { exact: true })).toBeVisible();
  expect(await dishNames(page)).toEqual(['New York cheesecake']);
  await search.fill('');
  await expect(page.getByText('17 dishes', { exact: true })).toBeVisible();

  // The filter: one line, opening to switches.
  const filter = page.getByRole('button', { name: /^Filter/ });
  await expect(filter).toContainText('By course, tag or diet');
  await filter.click();
  await page.getByRole('button', { name: /^Chicken \d+$/ }).click();
  await expect(page.getByText('2 dishes', { exact: true })).toBeVisible();
  expect((await dishNames(page)).sort()).toEqual(['Chicken makhani', 'Grilled chicken thighs']);
  await expect(filter).toContainText('Chicken');
  await expect(page).toHaveURL(/[?&]tag=/);
  await look(page, testInfo.outputPath('dishes-filter.png'));

  // Any within a group, all across groups.
  await page.getByRole('button', { name: /^Lamb \d+$/ }).click();
  await expect(page.getByText('3 dishes', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Curry \d+$/ }).click();
  await expect(page.getByText('1 dish', { exact: true })).toBeVisible();
  expect(await dishNames(page)).toEqual(['Chicken makhani']);
  await expect(filter).toContainText('Chicken · Lamb · Curry');

  // It is kept in the address: a reload shows the same list.
  await page.reload();
  await expect(page.getByText('1 dish', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Filter/ })).toContainText(
    'Chicken · Lamb · Curry',
  );

  // Nothing found says so, and clears.
  await page.getByRole('button', { name: /^Filter/ }).click();
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No dishes match the filter' })).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Clear filter' }).last().click();
  await expect(page.getByText('17 dishes', { exact: true })).toBeVisible();
  await expect(page).not.toHaveURL(/tag=|course=/);
});

test('the archived view has no filter', async ({ page }) => {
  await start(page, '/dishes?archived=1');
  await expect(page.getByRole('heading', { name: 'Archived dishes', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Filter/ })).toHaveCount(0);
});

test('the household’s tags: add one, rename one, remove one', async ({ page }, testInfo) => {
  await start(page, '/household');
  const section = page.getByRole('main');
  const ours = section.getByRole('group', { name: 'Ours' });
  const main = section.getByRole('group', { name: 'Main ingredient' });
  await expect(main).toContainText('The app gives these to a new dish.');
  await expect(ours).toContainText('Given by hand.');
  await expect(section.getByRole('group', { name: 'Occasion' })).toContainText(
    'except Summer: by hand',
  );
  // Read first: no fields until a tag is opened.
  await expect(section.getByRole('textbox')).toHaveCount(0);
  await look(page, testInfo.outputPath('household-tags.png'));

  // Add, to Ours. A name on the list is refused, in whichever group.
  await ours.getByRole('button', { name: 'Add a tag to Ours' }).click();
  const add = page.getByRole('dialog', { name: 'Add a tag to Ours' });
  await add.getByRole('button', { name: 'Add' }).click();
  await expect(add.getByText('Give the tag a name.')).toBeVisible();
  await add.getByLabel('Name').fill('chicken');
  await add.getByRole('button', { name: 'Add' }).click();
  await expect(add.getByText("There's already a tag called chicken.")).toBeVisible();
  await add.getByLabel('Name').fill('Lunchbox');
  await add.getByRole('button', { name: 'Add' }).click();
  await expect(add).toHaveCount(0);
  await expect(ours.getByRole('button', { name: 'Edit tag Lunchbox' })).toBeVisible();

  // Rename a starter tag: it is called that on its dishes too.
  await main.getByRole('button', { name: 'Edit tag Chicken' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit tag Chicken' });
  await edit.getByLabel('Name').fill('Poultry');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toHaveCount(0);
  await expect(main.getByRole('button', { name: 'Edit tag Poultry' })).toBeVisible();

  // Remove one: it says how many dishes it comes off.
  await ours.getByRole('button', { name: 'Edit tag Freezes well' }).click();
  await page
    .getByRole('dialog', { name: 'Edit tag Freezes well' })
    .getByRole('button', { name: 'Remove' })
    .click();
  const confirm = page.getByRole('dialog', { name: 'Remove the tag Freezes well?' });
  await expect(confirm).toContainText('It comes off the 1 dish that has it.');
  await confirm.getByRole('button', { name: 'Remove' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(ours.getByRole('button', { name: 'Edit tag Freezes well' })).toHaveCount(0);

  // On the dishes too. (By the app's own links: the fake's changes do not outlive a page load.)
  await page.getByRole('navigation').getByRole('link', { name: 'Dishes' }).click();
  await page.getByRole('link', { name: /^Black bean soup/ }).click();
  await expect(dishTags(page)).toHaveText(['Beans and lentils', 'Soup or stew', 'Make-ahead']);
  await page.getByRole('navigation').getByRole('link', { name: 'Dishes' }).click();
  await page.getByRole('link', { name: 'Grilled chicken thighs' }).click();
  await expect(dishTags(page)).toHaveText(['Poultry']);
});
