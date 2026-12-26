/**
 * Tags (design section 5, Tags): on the dish page and the form (6.5, 6.6), the
 * Dishes list's search and filter (6.4), and the household's list (6.7). A tag
 * here is any word on a dish: its tags, course, cuisines, methods and diets.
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
/** Under the search field: the tags offered while typing, and those that are on. */
const offered = (page: Page) => page.getByRole('group', { name: 'Tags', exact: true });
const showingOnly = (page: Page) => page.getByRole('group', { name: 'Showing only' });
const chipsIn = (group: ReturnType<typeof offered>) => group.locator('button[aria-pressed]');

test('a dish page shows its tags, and the form changes them', async ({ page }, testInfo) => {
  await start(page, '/dishes/d-soup');
  await expect(dishTags(page)).toHaveText([
    'Beans and lentils',
    'Soup or stew',
    'Vegetarian',
    'Gluten-free',
    'Freezes well',
    'Make-ahead',
  ]);
  await look(page, testInfo.outputPath('dish-page-tags.png'));

  await page.goto('/dishes/d-soup/edit');
  // One line, closed, showing them in brief; nothing is a switch until it is opened.
  await expect(tagsLine(page)).toContainText(
    'Beans and lentils · Soup or stew · Vegetarian · Gluten-free · Freezes well · Make-ahead',
  );
  await expect(chip(page, 'Dairy-free')).toHaveCount(0);
  await tagsLine(page).click();
  await expect(chip(page, 'Soup or stew')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Chicken')).toHaveAttribute('aria-pressed', 'false');
  // A diet the app did not give is given by hand, like any tag.
  await expect(chip(page, 'Vegetarian')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Gluten-free')).toHaveAttribute('aria-pressed', 'true');
  await chip(page, 'Dairy-free').click();
  await chip(page, 'Make-ahead').click();
  await expect(tagsLine(page)).toContainText(
    'Beans and lentils · Soup or stew · Vegetarian · Dairy-free · Gluten-free · Freezes well',
  );
  await look(page, testInfo.outputPath('dish-form-tags.png'));

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dishTags(page)).toHaveText([
    'Beans and lentils',
    'Soup or stew',
    'Vegetarian',
    'Dairy-free',
    'Gluten-free',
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
    'Vegetarian',
    'Gluten-free',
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

test('a new dish gets its diet from its ingredient list, never from its name', async ({
  page,
}, testInfo) => {
  await start(page, '/dishes/new');
  await page.getByLabel('Name').fill('Vegan chili');
  // The name says vegan; nothing is promised on its word.
  await expect(tagsLine(page)).not.toContainText('Vegan');
  const recipe = page.getByLabel('Recipe', { exact: true });
  await recipe.fill(
    'Ingredients\n- 2 cans black beans\n- 1 onion\n- 2 tablespoons olive oil\n\nSteps\n1. Simmer.',
  );
  await expect(tagsLine(page)).toContainText('Vegan');
  await expect(tagsLine(page)).toContainText('Gluten-free');
  // Sour cream makes it Vegetarian; chicken stock leaves it with no diet but Dairy-free.
  await recipe.fill(
    'Ingredients\n- 2 cans black beans\n- 1 onion\n- 1 cup sour cream\n\nSteps\n1. Simmer.',
  );
  await expect(tagsLine(page)).toContainText('Vegetarian');
  await expect(tagsLine(page)).not.toContainText('Vegan');
  await recipe.fill(
    'Ingredients\n- 2 cans black beans\n- 1 onion\n- 2 cups chicken stock\n\nSteps\n1. Simmer.',
  );
  await expect(tagsLine(page)).toContainText('Dairy-free');
  await expect(tagsLine(page)).not.toContainText('Vegetarian');
  // A stock has gluten in some brands, so Gluten-free goes too.
  await expect(tagsLine(page)).not.toContainText('Gluten-free');

  // The group is Diet, with its five.
  await tagsLine(page).click();
  const diet = page.getByRole('group', { name: 'Diet' });
  await expect(diet.locator('button[aria-pressed]')).toHaveText([
    'Vegan',
    'Vegetarian',
    'Pescatarian',
    'Dairy-free',
    'Gluten-free',
  ]);
  await expect(chip(page, 'Dairy-free')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Gluten-free')).toHaveAttribute('aria-pressed', 'false');
  await look(page, testInfo.outputPath('new-dish-diet.png'));

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Vegan chili', level: 1 })).toBeVisible();
  await expect(dishTags(page)).toHaveText(['Vegetables', 'Soup or stew', 'Dairy-free']);
});

test('a stricter diet answers for a looser one in the filter', async ({ page }, testInfo) => {
  await start(page, '/dishes');
  await page.getByRole('button', { name: /^Filter/ }).click();
  const diet = page.getByRole('group', { name: 'Diet' });
  // Each says how many dishes it finds.
  await expect(diet.getByRole('button', { name: /^Vegetarian \d+$/ })).toBeVisible();
  await look(page, testInfo.outputPath('dishes-filter-diet.png'));
  const said = async (name: string) =>
    Number(
      (await diet.getByRole('button', { name: new RegExp(`^${name} \\d+$`) }).innerText())
        .trim()
        .split(/\s+/)
        .pop(),
    );
  const vegetarian = await said('Vegetarian');
  const pescatarian = await said('Pescatarian');
  expect(vegetarian).toBeGreaterThan(0);
  expect(pescatarian).toBeGreaterThanOrEqual(vegetarian);
  await diet.getByRole('button', { name: /^Vegetarian \d+$/ }).click();
  await expect(chipsIn(showingOnly(page))).toHaveText(['Vegetarian']);
  await expect(page.getByText(new RegExp(`^${vegetarian} dish(es)?$`))).toBeVisible();
  // Pescatarian finds the vegetarian dishes too: this soup is tagged Vegetarian only.
  await showingOnly(page).getByRole('button', { name: 'Vegetarian' }).click();
  await diet.getByRole('button', { name: /^Pescatarian \d+$/ }).click();
  await expect(chipsIn(showingOnly(page))).toHaveText(['Pescatarian']);
  await expect(page.getByText(new RegExp(`^${pescatarian} dish(es)?$`))).toBeVisible();
  expect(await dishNames(page)).toContain('Black bean soup with toasted cumin seed crema');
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
  await expect(filter).toContainText('By course, cuisine, method or tag');
  await filter.click();
  await page.getByRole('button', { name: /^Chicken \d+$/ }).click();
  await expect(page.getByText('2 dishes', { exact: true })).toBeVisible();
  expect((await dishNames(page)).sort()).toEqual(['Chicken makhani', 'Grilled chicken thighs']);
  await expect(filter).toContainText('1 on');
  await expect(chipsIn(showingOnly(page))).toHaveText(['Chicken']);
  await expect(page).toHaveURL(/[?&]tag=/);
  await look(page, testInfo.outputPath('dishes-filter.png'));

  // Any within a group, all across groups.
  await page.getByRole('button', { name: /^Lamb \d+$/ }).click();
  await expect(page.getByText('3 dishes', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Curry \d+$/ }).click();
  await expect(page.getByText('1 dish', { exact: true })).toBeVisible();
  expect(await dishNames(page)).toEqual(['Chicken makhani']);
  await expect(filter).toContainText('3 on');
  await expect(chipsIn(showingOnly(page))).toHaveText(['Chicken', 'Lamb', 'Curry']);

  // It is kept in the address: a reload shows the same list.
  await page.reload();
  await expect(page.getByText('1 dish', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Filter/ })).toContainText('3 on');
  await expect(showingOnly(page).getByRole('button', { name: 'Curry' })).toBeVisible();

  // Nothing found says so, and clears.
  await page.getByRole('button', { name: /^Filter/ }).click();
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No dishes match the filter' })).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Clear filter' }).last().click();
  await expect(page.getByText('17 dishes', { exact: true })).toBeVisible();
  await expect(page).not.toHaveURL(/tag=|course=/);
});

test('several tags are picked by typing: a cuisine with a tag', async ({ page }, testInfo) => {
  await start(page, '/dishes');
  const search = page.getByRole('searchbox', { name: 'Search dishes' });
  await expect(offered(page)).toHaveCount(0);
  await expect(showingOnly(page)).toHaveCount(0);

  // What the text could mean is offered; picking one empties the field.
  await search.fill('ind');
  await expect(chipsIn(offered(page))).toHaveText(['Indian']);
  await offered(page).getByRole('button', { name: 'Indian' }).click();
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await expect(page).toHaveURL(/[?&]cuisine=Indian/);
  await expect(chipsIn(showingOnly(page))).toHaveText(['Indian']);
  expect((await dishNames(page)).sort()).toEqual(['Chicken makhani', 'Red lentil dal']);

  // The next one narrows it: a dish needs both.
  await search.fill('chick');
  await expect(offered(page).getByRole('button', { name: /^Chicken \d+$/ })).toBeVisible();
  await look(page, testInfo.outputPath('dishes-offered.png'));
  await offered(page)
    .getByRole('button', { name: /^Chicken \d+$/ })
    .click();
  await expect(page.getByText('1 dish', { exact: true })).toBeVisible();
  expect(await dishNames(page)).toEqual(['Chicken makhani']);
  await expect(chipsIn(showingOnly(page))).toHaveText(['Indian', 'Chicken']);
  await expect(page.getByRole('button', { name: /^Filter/ })).toContainText('2 on');
  await look(page, testInfo.outputPath('dishes-picked.png'));

  // One that is on is not offered again, and switches off where it shows.
  await search.fill('chick');
  await expect(offered(page)).toHaveCount(0);
  await search.fill('');
  await showingOnly(page).getByRole('button', { name: 'Indian' }).click();
  await expect(page.getByText('2 dishes', { exact: true })).toBeVisible();
  await showingOnly(page).getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByText('17 dishes', { exact: true })).toBeVisible();
  await expect(showingOnly(page)).toHaveCount(0);
});

test('a diet and a cuisine together find the dishes that are both', async ({ page }) => {
  test.skip(process.env.E2E_API === 'fake', 'adds through the server, then reads the list');
  await start(page, '/dishes');
  const recipe = (cuisine: string, diet: string) => ({
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    recipeCuisine: cuisine,
    suitableForDiet: [`https://schema.org/${diet}Diet`],
  });
  await page.request.post('/api/dishes', {
    data: { name: 'Pasta al pomodoro', recipe: recipe('Italian', 'Vegan') },
  });
  await page.request.post('/api/dishes', {
    data: { name: 'Chana masala', recipe: recipe('Indian', 'Vegan') },
  });
  await page.goto('/dishes');
  const search = page.getByRole('searchbox', { name: 'Search dishes' });
  await search.fill('vegan');
  await offered(page).getByRole('button', { name: 'Vegan' }).click();
  expect((await dishNames(page)).sort()).toEqual(['Chana masala', 'Pasta al pomodoro']);
  await search.fill('ital');
  await offered(page).getByRole('button', { name: 'Italian' }).click();
  await expect(page.getByText('1 dish', { exact: true })).toBeVisible();
  expect(await dishNames(page)).toEqual(['Pasta al pomodoro']);
  await expect(page).toHaveURL(/cuisine=Italian/);
  // A diet is a tag like any other.
  await expect(page).toHaveURL(/cuisine=Italian&?/);
  await expect(chipsIn(showingOnly(page))).toHaveText(['Italian', 'Vegan']);
});

test('a tag and a detail on a dish page open the dishes that share it', async ({
  page,
}, testInfo) => {
  await start(page, '/dishes/d-soup');
  await dishTags(page).getByRole('link', { name: 'Soup or stew' }).click();
  await expect(page.getByRole('heading', { name: 'Dishes', level: 1 })).toBeVisible();
  await expect(chipsIn(showingOnly(page))).toHaveText(['Soup or stew']);
  expect(await dishNames(page)).toContain('Black bean soup with toasted cumin seed crema');
  await look(page, testInfo.outputPath('dishes-from-a-tag.png'));

  // What the dish is, above its name: the course is a link too.
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Black bean soup');
  await page
    .getByRole('banner')
    .or(page.getByRole('main'))
    .getByRole('link', { name: 'Main', exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/[?&]course=Main/);
  await expect(chipsIn(showingOnly(page))).toHaveText(['Main']);
});

test('a tag on the Household page links to its dishes', async ({ page }, testInfo) => {
  await start(page, '/household');
  await page.getByRole('main').getByRole('button', { name: 'Edit tag Chicken' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit tag Chicken' });
  await expect(dialog.getByRole('link', { name: 'See the 2 dishes that have it' })).toBeVisible();
  await look(page, testInfo.outputPath('household-tag-dialog.png'));
  await dialog.getByRole('link', { name: 'See the 2 dishes that have it' }).click();
  await expect(page.getByRole('heading', { name: 'Dishes', level: 1 })).toBeVisible();
  await expect(chipsIn(showingOnly(page))).toHaveText(['Chicken']);
  await expect(page.getByText('2 dishes', { exact: true })).toBeVisible();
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
  await expect(dishTags(page)).toHaveText([
    'Beans and lentils',
    'Soup or stew',
    'Vegetarian',
    'Gluten-free',
    'Make-ahead',
  ]);
  await page.getByRole('navigation').getByRole('link', { name: 'Dishes' }).click();
  await page.getByRole('link', { name: 'Grilled chicken thighs' }).click();
  await expect(dishTags(page)).toHaveText(['Poultry']);
});
