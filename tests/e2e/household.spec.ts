/** Household (design 6.7), against the fake Api. */
import { expect, test, type Page } from './fixtures';

async function start(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Penny' }).click();
  await expect(page.getByRole('button', { name: /You are Penny/ })).toBeVisible();
  await page.goto('/household');
  await expect(page.getByRole('heading', { name: 'Household', level: 1 })).toBeVisible();
}

const personCard = (page: Page, name: string) =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });

test('people are listed read-only with their notes', async ({ page }, testInfo) => {
  await start(page);
  await expect(personCard(page, 'Penny')).toContainText('You');
  await expect(personCard(page, 'Penny')).toContainText('No notes');
  await expect(personCard(page, 'Theo')).toContainText('Tree nut allergy.');
  await expect(personCard(page, 'Hana')).toContainText('Not a fan of spicy food.');
  // Read first: no fields until Edit is chosen.
  await expect(page.getByRole('textbox')).toHaveCount(0);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath('household.png'), fullPage: true });
});

test('add a person with only a name, give them notes, then remove them', async ({
  page,
}, testInfo) => {
  await start(page);
  await page.getByRole('button', { name: 'Add person' }).click();
  const add = page.getByRole('dialog', { name: 'Add person' });
  await add.getByRole('button', { name: 'Add' }).click();
  await expect(add.getByText('Give them a name.')).toBeVisible();
  await add.getByLabel('Name').fill('Kayla');
  await add.getByRole('button', { name: 'Add' }).click();
  await expect(add).toHaveCount(0);
  await expect(personCard(page, 'Kayla')).toContainText('No notes');

  await page.getByRole('button', { name: 'Edit Kayla' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Kayla' });
  await edit.getByLabel('Notes').fill('Dairy and gluten intolerant.');
  await page.screenshot({
    path: testInfo.outputPath('household-edit.png'),
    animations: 'disabled',
  });
  await edit.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(edit).toHaveCount(0);
  await expect(personCard(page, 'Kayla')).toContainText('Dairy and gluten intolerant.');

  // Kayla has no feedback, so she can be removed.
  await page.getByRole('button', { name: 'Edit Kayla' }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Remove Kayla?' });
  await confirm.getByRole('button', { name: 'Remove' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(personCard(page, 'Kayla')).toHaveCount(0);
});

test('renaming yourself updates the name chip', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Edit Penny' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Penny' });
  await edit.getByLabel('Name').fill('');
  await edit.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(edit.getByText('Give them a name.')).toBeVisible();
  await edit.getByLabel('Name').fill('Penny G');
  await edit.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(edit).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'You are Penny G. Change who you are' }),
  ).toBeVisible();
  await expect(personCard(page, 'Penny G')).toContainText('You');

  // Cancel leaves things as they were.
  await page.getByRole('button', { name: 'Edit Theo' }).click();
  const theo = page.getByRole('dialog', { name: 'Edit Theo' });
  await theo.getByLabel('Notes').fill('Changed my mind');
  await theo.getByRole('button', { name: 'Cancel' }).click();
  await expect(personCard(page, 'Theo')).toContainText('Tree nut allergy.');
});

test('someone with feedback cannot be removed, and the reason is shown', async ({
  page,
}, testInfo) => {
  await start(page);
  await page.getByRole('button', { name: 'Edit Hana' }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Remove Hana?' });
  await confirm.getByRole('button', { name: 'Remove' }).click();
  await expect(
    confirm.getByText(
      'Someone who has left feedback cannot be removed. You can rename them instead.',
    ),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('household-remove-refused.png'),
    animations: 'disabled',
  });
  await confirm.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit Hana' })).toBeVisible();
  await page
    .getByRole('dialog', { name: 'Edit Hana' })
    .getByRole('button', { name: 'Cancel' })
    .click();
  await expect(personCard(page, 'Hana')).toBeVisible();
});

test.describe('calendar feed', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('make the link, copy it, and replace it with a new one', async ({ page }, testInfo) => {
    await start(page);
    const calendar = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Calendar', exact: true }) });
    await expect(calendar.getByRole('textbox')).toHaveCount(0);
    await calendar.getByRole('button', { name: 'Make a calendar link' }).click();

    const field = calendar.getByLabel('Calendar link');
    await expect(field).toHaveValue(/\/calendar\/[A-Za-z0-9_-]+\.ics$/);
    const first = await field.inputValue();
    expect(first.startsWith(new URL(page.url()).origin)).toBe(true);
    await expect(calendar.getByRole('link', { name: 'Add to Apple Calendar' })).toHaveAttribute(
      'href',
      first.replace(/^http:/, 'webcal:'),
    );

    await calendar.getByRole('button', { name: 'Copy link' }).click();
    await expect(calendar.getByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(first);
    await page.screenshot({ path: testInfo.outputPath('household-calendar.png'), fullPage: true });

    if (process.env.E2E_API !== 'fake') {
      const feed = await page.request.get(first);
      expect(feed.ok()).toBe(true);
      expect(feed.headers()['content-type']).toBe('text/calendar; charset=utf-8');
      expect(await feed.text()).toContain('BEGIN:VEVENT');
    }

    await calendar.getByRole('button', { name: 'Make a new link' }).click();
    const confirm = page.getByRole('dialog', { name: 'Make a new link?' });
    await expect(confirm).toContainText('The current link will stop working.');
    await page.screenshot({
      path: testInfo.outputPath('household-calendar-new-link.png'),
      animations: 'disabled',
    });
    await confirm.getByRole('button', { name: 'Make a new link' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(field).not.toHaveValue(first);
    await expect(field).toHaveValue(/\/calendar\/[A-Za-z0-9_-]+\.ics$/);

    if (process.env.E2E_API !== 'fake') {
      expect((await page.request.get(first)).status()).toBe(404);
      expect((await page.request.get(await field.inputValue())).ok()).toBe(true);
    }
  });
});
