/**
 * The usage dashboards at /internal/dash (design 6.13): an internal page
 * outside the app's chrome and "who are you?", which reads the usage log and
 * reports nothing to it.
 *
 * On the fixtures, tonight has Black bean soup, the galette and the cheesecake.
 */
import { expect, test } from './fixtures';
import { addDays } from '../../src/shared/dates';
import { USAGE_HEADERS } from '../../src/shared/types';

const PARTS = ['1. Rating tonight', '2. Planning', '3. Getting recipes in', '4. Friction'];

test('the four dashboards, with no chrome and no "who are you?"', async ({ page }, testInfo) => {
  await page.goto('/internal/dash');
  for (const name of PARTS) {
    await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
  }
  await expect(page.getByRole('heading', { name: 'Usage dashboards', level: 1 })).toBeVisible();
  await expect(page.getByText('Who are you?')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
  // From the rows alone: the fixtures' past dinners, by week.
  await expect(page.getByRole('cell', { name: /^\d{4}-\d{2}-\d{2}$/ }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Everything' }).click();
  await expect(page).toHaveURL(/\/internal\/dash\?days=all$/);
  await expect(page.getByRole('button', { name: 'Everything' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.screenshot({ path: testInfo.outputPath('dash-empty-log.png'), fullPage: true });
});

test('what the log holds shows up, and opening the page adds nothing', async ({
  page,
}, testInfo) => {
  test.skip(process.env.E2E_API === 'fake', 'the usage log is the server’s');
  const { today, people } = (await (await page.request.get('/api/bootstrap')).json()) as {
    today: string;
    people: { id: string; name: string }[];
  };
  const [penny, theo] = people;
  const headers = (person: string, action?: string) => ({
    [USAGE_HEADERS.layout]: 'phone',
    [USAGE_HEADERS.screen]: '/',
    [USAGE_HEADERS.person]: person,
    ...(action ? { [USAGE_HEADERS.action]: action } : {}),
  });

  // A dish put on a day from the recipe box, two days ahead: the page's report and the change.
  const dishes = (await (await page.request.get('/api/dishes')).json()) as { id: string }[];
  const report = await page.request.post('/api/usage', {
    headers: headers(penny!.id),
    data: {
      appVersion: 'dev',
      events: [
        {
          name: 'dish_put_on_day',
          agoMs: 0,
          actionId: 'dash-e2e-1',
          detail: { control: 'box_add', suggested: 'rested' },
        },
        { name: 'dishes_searched', agoMs: 0, detail: { found: 0 } },
      ],
    },
  });
  expect(report.ok()).toBe(true);
  const added = await page.request.post('/api/cooks', {
    headers: headers(penny!.id, 'dash-e2e-1'),
    data: { dishId: dishes[dishes.length - 1]!.id, date: addDays(today, 2) },
  });
  expect(added.ok()).toBe(true);

  // Penny enters Theo's stars for tonight's first dish.
  const sheet = (await (await page.request.get(`/api/days/${today}`)).json()) as {
    cooks: { id: string }[];
  };
  const stars = await page.request.put(`/api/cooks/${sheet.cooks[0]!.id}/feedback/${theo!.id}`, {
    headers: headers(penny!.id),
    data: { stars: 2 },
  });
  expect(stars.ok()).toBe(true);

  const before = (
    (await (await page.request.get('/api/__test/usage')).json()) as {
      events: unknown[];
    }
  ).events.length;

  await page.goto('/internal/dash?days=7');
  await expect(page.getByRole('row', { name: /Recipe box: Add/ })).toContainText('1');
  await expect(page.getByRole('row', { name: /Liked and rested/ })).toContainText('1');
  await expect(page.getByRole('row', { name: /1–2 days ahead/ })).toContainText('1');
  const whose = page.locator('.dash-panel', {
    has: page.getByRole('heading', { name: 'Who enters whose stars' }),
  });
  await expect(whose.getByRole('row', { name: `${penny!.name} ${theo!.name} 1` })).toBeVisible();
  await expect(page.getByRole('row', { name: /^On the day/ })).toContainText('1');
  await expect(page.getByRole('row', { name: /^\/ 1 1/ })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('dash-with-events.png'), fullPage: true });

  // The page sends nothing to the log, even when it is hidden and closed.
  await page.goto('about:blank');
  const after = (
    (await (await page.request.get('/api/__test/usage')).json()) as {
      events: unknown[];
    }
  ).events.length;
  expect(after).toBe(before);
});
