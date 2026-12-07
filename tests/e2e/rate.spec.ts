/**
 * Day rating sheet (design 6.2) and the cooks on the dish page (6.5), against the fake Api.
 *
 * The fake lives in memory and resets on every full page load, so each flow
 * starts with one `goto` and then moves around inside the app.
 *
 * Seed (src/shared/fixtures.ts): tonight has soup (c-15, Theo 5 stars),
 * galette (c-16) and cheesecake (c-17); c-05 Shrimp tacos is a split verdict
 * with a photo; c-07 Shakshuka has no feedback; c-13 Ravioli has only Theo's
 * rating; c-18 Hamburgers is tomorrow.
 */
import { deflateSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from './fixtures';

const SOUP = 'Black bean soup with toasted cumin seed crema';
const GALETTE = 'Burst tomato galette with corn and zucchini';
const CHEESECAKE = 'New York cheesecake';

test.beforeEach(async ({ page }) => {
  // Skip the who-are-you picker (the smoke test covers it): this device is Penny's.
  await page.addInitScript(() => {
    window.localStorage.setItem('crowd-pleasers.person', 'p-penny');
  });
});

/** A dish section on the rating sheet. */
const section = (page: Page, dish: string) => page.getByRole('region', { name: dish });
/** One person's row in a section. */
const row = (s: Locator, person: string) =>
  s.getByRole('listitem').filter({ has: s.page().getByRole('button', { name: person }) });
const stars = (s: Locator, person: string) =>
  s.getByRole('group', { name: new RegExp(`^${person}'s rating`) });

async function rate(s: Locator, person: string, n: number) {
  await stars(s, person)
    .getByRole('button', { name: `${n} star${n > 1 ? 's' : ''}`, exact: true })
    .click();
  await expect(
    stars(s, person).getByRole('button', { name: `${n} star${n > 1 ? 's' : ''}, tap to clear` }),
  ).toBeVisible();
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Today in the browser's zone, which is the zone the fake uses. */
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

// A small real PNG (a warm gradient) for photo uploads.
function crc32(buf: Buffer): number {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function makePng(width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.writeUInt8(8, 8); // bit depth
  ihdr.writeUInt8(2, 9); // RGB
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const o = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) {
      raw[o + 1 + x * 3] = 200 + Math.round((55 * x) / width);
      raw[o + 2 + x * 3] = 90 + Math.round((80 * y) / height);
      raw[o + 3 + x * 3] = 50;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The cook the dish page was opened from (design 6.5). */
const thisCook = (page: Page) => page.getByRole('group', { name: 'This cook' });

test('rate tonight in one pass for Penny and Theo; the summary shows it', async ({
  page,
}, testInfo) => {
  // Tonight's soup: Theo has rated it, Penny has not, so the button says Rate.
  await page.goto('/cooks/c-15');
  await expect(page.getByRole('heading', { name: SOUP })).toBeVisible();
  await expect(thisCook(page).getByRole('link', { name: 'Edit ratings' })).toHaveCount(0);
  await thisCook(page).getByRole('link', { name: 'Rate', exact: true }).click();

  await expect(page).toHaveURL(/\/days\/\d{4}-\d{2}-\d{2}\/rate\?cook=c-15$/);
  await expect(page.getByRole('heading', { name: 'Tonight', exact: true })).toBeVisible();
  await expect(page.getByRole('region')).toHaveCount(3);

  const soup = section(page, SOUP);
  const galette = section(page, GALETTE);
  const cheesecake = section(page, CHEESECAKE);

  // Every member has a row in every section; Penny (you) is first and open.
  for (const s of [soup, galette, cheesecake]) {
    const names = s.getByRole('listitem').getByRole('button', { expanded: true });
    await expect(names).toHaveCount(1);
    await expect(names).toHaveText(/Penny\s*\(you\)/);
    await expect(s.getByRole('group', { name: /rating for/ })).toHaveCount(3);
  }
  await expect(stars(soup, 'Theo').getByRole('button', { pressed: true })).toHaveAccessibleName(
    '5 stars, tap to clear',
  );

  // Penny: stars on all three, "I made it" on the soup and galette.
  await rate(soup, 'Penny', 4);
  await rate(galette, 'Penny', 5);
  await rate(cheesecake, 'Penny', 3);
  await row(soup, 'Penny').getByRole('button', { name: 'I made it' }).click();
  await expect(row(soup, 'Penny').getByRole('button', { name: 'I made it' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await row(galette, 'Penny').getByRole('button', { name: 'I made it' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' }).first()).toBeVisible();

  // Theo: open his row on the galette for a comment; stars on the cheesecake.
  await expect(row(galette, 'Theo').getByRole('textbox')).toHaveCount(0);
  await row(galette, 'Theo').getByRole('button', { name: 'Theo' }).click();
  await rate(galette, 'Theo', 4);
  await row(galette, 'Theo')
    .getByRole('textbox', { name: "Theo's comment" + ` on ${GALETTE}` })
    .fill('The corn was the best part');
  await rate(cheesecake, 'Theo', 5);

  // Penny's soup comment, typed and left straight away with Done: it still saves.
  await row(soup, 'Penny')
    .getByRole('textbox', { name: `Penny's comment on ${SOUP}` })
    .fill('Crema needed more lime');

  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: testInfo.outputPath('sheet.png'), fullPage: true });

  await page.getByRole('button', { name: 'Done' }).click();

  // Back on the soup's summary, refreshed: two ratings, Penny's comment, made by Penny.
  await expect(page).toHaveURL(/\/dishes\/d-soup\?cook=c-15$/);
  const cook = thisCook(page);
  await expect(cook.getByLabel('Average 4.5 out of 5, 2 ratings')).toBeVisible();
  await expect(cook.getByText('Made by Penny')).toBeVisible();
  const penny = cook.getByRole('listitem').filter({ hasText: 'Penny' });
  await expect(penny.getByRole('img', { name: '4 out of 5 stars' })).toBeVisible();
  await expect(penny).toContainText('Crema needed more lime');
  await expect(cook.getByRole('link', { name: 'Edit ratings' })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: testInfo.outputPath('summary-after-rating.png'), fullPage: true });

  // Reopen the sheet: everything is still there, including Theo's galette comment.
  await cook.getByRole('link', { name: 'Edit ratings' }).click();
  await expect(stars(galette, 'Penny').getByRole('button', { pressed: true })).toHaveAccessibleName(
    '5 stars, tap to clear',
  );
  await row(galette, 'Theo').getByRole('button', { name: 'Theo' }).click();
  await expect(row(galette, 'Theo').getByRole('textbox')).toHaveValue('The corn was the best part');
  await expect(
    stars(cheesecake, 'Theo').getByRole('button', { pressed: true }),
  ).toHaveAccessibleName('5 stars, tap to clear');
});

test('tapping the current star again clears it', async ({ page }) => {
  await page.goto('/cooks/c-15');
  await thisCook(page).getByRole('link', { name: 'Rate', exact: true }).click();
  const soup = section(page, SOUP);

  await rate(soup, 'Theo', 3);
  await stars(soup, 'Theo').getByRole('button', { name: '3 stars, tap to clear' }).click();
  await expect(stars(soup, 'Theo').getByRole('button', { pressed: true })).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Saved' }).first()).toBeVisible();

  // The cleared rating is saved: it was the soup's only feedback, so nothing is left.
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/dishes\/d-soup\?cook=c-15$/);
  await expect(page.getByText('No feedback yet')).toBeVisible();
  await expect(thisCook(page).getByRole('link', { name: 'Rate', exact: true })).toBeVisible();
});

test('on desktop the sheet opens over the plan, which keeps its place', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'on a phone the sheet is a page of its own');
  await page.goto('/');
  const days = page.locator('[data-date]');
  await expect(days).toHaveCount(9);
  await page.getByRole('button', { name: 'Earlier' }).click();
  await expect(days).toHaveCount(16);

  await page.getByRole('link', { name: 'Rate', exact: true }).click();
  await expect(page).toHaveURL(/\/days\/\d{4}-\d{2}-\d{2}\/rate$/);
  const sheet = page.getByRole('dialog', { name: 'Tonight' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('region')).toHaveCount(3);

  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(days).toHaveCount(16);

  // Opened directly (a fresh tab or a shared link), it is a page of its own.
  await page.goto(`/days/${await browserToday(page)}/rate`);
  await expect(page.getByRole('heading', { name: 'Tonight', exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('?cook= scrolls the sheet to that dish', async ({ page }, testInfo) => {
  await page.goto('/cooks/c-17');
  await expect(page.getByRole('heading', { name: CHEESECAKE })).toBeVisible();
  await thisCook(page).getByRole('link', { name: 'Rate', exact: true }).click();
  await expect(page).toHaveURL(/\?cook=c-17$/);

  const cheesecake = section(page, CHEESECAKE);
  await expect(cheesecake).toBeInViewport();
  // The page scrolls on a phone; on desktop the sheet is a modal that scrolls inside.
  await expect
    .poll(() =>
      page.evaluate(
        () => window.scrollY + (document.querySelector('.cp-modal-sheet__scroll')?.scrollTop ?? 0),
      ),
    )
    .toBeGreaterThan(0);
  await page.screenshot({ path: testInfo.outputPath('sheet-scrolled.png') });
});

test('add and remove a photo on the sheet', async ({ page }, testInfo) => {
  await page.goto('/cooks/c-16');
  await thisCook(page).getByRole('link', { name: 'Rate', exact: true }).click();
  const galette = section(page, GALETTE);
  await expect(galette.getByRole('button', { name: /View photo/ })).toHaveCount(0);

  await galette
    .locator('input[type="file"]')
    .setInputFiles({ name: 'galette.png', mimeType: 'image/png', buffer: makePng(160, 120) });
  await expect(galette.getByRole('button', { name: `View photo 1 of ${GALETTE}` })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('sheet-photo.png') });

  // Tap to view it larger, then close.
  await galette.getByRole('button', { name: `View photo 1 of ${GALETTE}` }).click();
  await expect(page.getByRole('dialog', { name: GALETTE })).toBeVisible();
  await page.keyboard.press('Escape');
  // Only the photo closes; on desktop the sheet is itself a dialog and stays open.
  await expect(page.getByRole('dialog', { name: GALETTE })).toHaveCount(0);
  await expect(section(page, GALETTE)).toBeVisible();

  // The summary shows it (a photo is activity: no stars yet).
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/dishes\/d-galette\?cook=c-16$/);
  await expect(page.getByRole('button', { name: `View photo 1 of ${GALETTE}` })).toBeVisible();
  await expect(page.getByText('No ratings yet')).toBeVisible();

  // Remove it again from the sheet.
  await thisCook(page).getByRole('link', { name: 'Rate', exact: true }).click();
  await galette.getByRole('button', { name: 'Remove photo 1' }).click();
  await expect(galette.getByRole('button', { name: /View photo/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('No feedback yet')).toBeVisible();
});

test('past cooks on the dish page: Edit ratings when Penny has rated, Rate when not', async ({
  page,
}, testInfo) => {
  // Shrimp tacos: a split verdict with a photo; Penny rated it and made it.
  // An old cook link lands on the dish page at that cook.
  await page.goto('/cooks/c-05');
  await expect(page).toHaveURL(/\/dishes\/d-tacos\?cook=c-05$/);
  await expect(page.getByRole('heading', { name: 'Shrimp tacos', level: 1 })).toBeVisible();
  const cook = thisCook(page);
  await expect(cook.getByLabel('Average 4.0 out of 5, 3 ratings')).toBeVisible();
  await expect(cook.getByText('Made by Penny')).toBeVisible();
  await expect(cook.getByText('Too spicy for me')).toBeVisible();
  await expect(cook.getByRole('img', { name: '2 out of 5 stars' })).toBeVisible();
  await expect(cook.getByRole('link', { name: 'Edit ratings' })).toBeVisible();
  await expect(cook.getByRole('link', { name: 'Rate', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Plan' }).first()).toBeVisible();
  // It is not repeated as Last time or under Earlier.
  await expect(page.getByRole('group', { name: 'Last time' })).toHaveCount(0);
  await expect(page.getByText('No other times yet.')).toBeVisible();

  // The photo opens larger.
  await page.getByRole('button', { name: 'View photo 1 of Shrimp tacos' }).click();
  await expect(page.getByRole('dialog', { name: 'Shrimp tacos' })).toBeVisible();
  await page.keyboard.press('Escape');

  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: testInfo.outputPath('summary-tacos.png'), fullPage: true });

  // Edit ratings opens that day's sheet, at the tacos, with the date as the title.
  await cook.getByRole('link', { name: 'Edit ratings' }).click();
  await expect(page).toHaveURL(/\/days\/\d{4}-\d{2}-\d{2}\/rate\?cook=c-05$/);
  await expect(page.getByRole('heading', { name: 'Tonight', exact: true })).toHaveCount(0);
  await expect(page.getByText('10 days ago')).toBeVisible();
  await expect(
    stars(section(page, 'Shrimp tacos'), 'Hana').getByRole('button', { pressed: true }),
  ).toHaveAccessibleName('2 stars, tap to clear');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/dishes\/d-tacos\?cook=c-05$/);

  // Ravioli three days ago: only Theo rated it.
  await page.goto('/cooks/c-13');
  await expect(page.getByRole('heading', { name: 'Ravioli', level: 1 })).toBeVisible();
  await expect(cook.getByLabel('Average 5.0 out of 5, 1 rating')).toBeVisible();
  await expect(thisCook(page).getByRole('link', { name: 'Rate', exact: true })).toBeVisible();
  await expect(cook.getByRole('link', { name: 'Edit ratings' })).toHaveCount(0);
  // The earlier Ravioli, which Penny rated, is Last time, with its own button.
  await expect(
    page.getByRole('group', { name: 'Last time' }).getByRole('link', { name: 'Edit ratings' }),
  ).toHaveCount(1);

  // Shakshuka: planned, never touched.
  await page.goto('/cooks/c-07');
  await expect(page.getByText('No feedback yet')).toBeVisible();
  await expect(thisCook(page).getByRole('link', { name: 'Rate', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('summary-no-feedback.png'), fullPage: true });
});

test('a future cook has nothing to rate', async ({ page }, testInfo) => {
  await page.goto('/cooks/c-18');
  await expect(page).toHaveURL(/\/dishes\/d-burgers\?cook=c-18$/);
  await expect(page.getByRole('heading', { name: 'Hamburgers', level: 1 })).toBeVisible();
  const cook = thisCook(page);
  await expect(cook.getByText('Planned', { exact: true })).toBeVisible();
  await expect(cook.getByRole('link', { name: 'Rate', exact: true })).toHaveCount(0);
  await expect(cook.getByRole('link', { name: 'Edit ratings' })).toHaveCount(0);
  await expect(cook.getByRole('button', { name: 'Actions for Hamburgers' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('summary-future.png'), fullPage: true });

  // The sheet for a future day says so instead of showing rows.
  const tomorrow = addDays(await browserToday(page), 1);
  await page.goto(`/days/${tomorrow}/rate`);
  await expect(page.getByRole('heading', { name: 'Not yet' })).toBeVisible();
  await expect(page.getByRole('group', { name: /rating for/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to the plan' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('a day with no dishes has nothing to rate', async ({ page }) => {
  const today = await (async () => {
    await page.goto('/kit');
    return browserToday(page);
  })();
  // Two days ago has no cooks in the seed.
  await page.goto(`/days/${addDays(today, -2)}/rate`);
  await expect(page.getByRole('heading', { name: 'Nothing to rate' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/$/);
});

/**
 * Saves that fail (design 6.2: every change saves on its own, straight away).
 * Only the http Api sends requests that can be made to fail, so these skip on the fake.
 */
test.describe('when a save fails', () => {
  test.skip(process.env.E2E_API === 'fake', 'needs real requests to intercept');

  const FEEDBACK = '**/api/cooks/*/feedback/*';
  const serverError = {
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      error: { code: 'internal', message: 'Something went wrong on the server.' },
    }),
  };

  /** Penny's feedback on a cook as the server has it, or undefined if she has none. */
  async function storedFeedback(page: Page, cookId: string) {
    const date = /\/days\/(\d{4}-\d{2}-\d{2})\/rate/.exec(page.url())![1];
    const res = await page.request.get(`/api/days/${date}`);
    expect(res.ok()).toBe(true);
    const sheet = (await res.json()) as {
      cooks: {
        id: string;
        feedback: { personId: string; stars: number | null; comment: string }[];
      }[];
    };
    return sheet.cooks.find((c) => c.id === cookId)?.feedback.find((f) => f.personId === 'p-penny');
  }

  async function openSoupSheet(page: Page) {
    await page.goto('/cooks/c-15');
    await thisCook(page).getByRole('link', { name: 'Rate', exact: true }).click();
    const soup = section(page, SOUP);
    await expect(stars(soup, 'Penny')).toBeVisible();
    return soup;
  }

  test('a star that does not save goes back, says so, and can be tapped again', async ({
    page,
  }, testInfo) => {
    const soup = await openSoupSheet(page);
    await page.route(FEEDBACK, (route) =>
      route.request().method() === 'PUT' ? route.fulfill(serverError) : route.continue(),
    );

    await stars(soup, 'Penny').getByRole('button', { name: '4 stars', exact: true }).click();

    // The star goes back to empty, the row says it was not saved, and the server has nothing.
    await expect(stars(soup, 'Penny').getByRole('button', { pressed: true })).toHaveCount(0);
    await expect(row(soup, 'Penny').getByRole('status')).toHaveText('Not saved. Try again.');
    // A 500 is not in the contract's error codes, so the client shows its generic message.
    await expect(row(soup, 'Penny').getByRole('alert')).toHaveText(
      'Something went wrong. Try again.',
    );
    expect(await storedFeedback(page, 'c-15')).toBeUndefined();
    await page.screenshot({ path: testInfo.outputPath('sheet-not-saved.png') });

    // Once the server answers again, the same tap saves and the error clears.
    await page.unroute(FEEDBACK);
    await rate(soup, 'Penny', 4);
    await expect(row(soup, 'Penny').getByRole('status')).toHaveText('Saved');
    await expect(row(soup, 'Penny').getByRole('alert')).toHaveCount(0);
    expect((await storedFeedback(page, 'c-15'))?.stars).toBe(4);
  });

  test('a comment that does not save goes back to what was saved', async ({ page }) => {
    const soup = await openSoupSheet(page);
    await page.route(FEEDBACK, (route) =>
      route.request().method() === 'PUT' ? route.abort('failed') : route.continue(),
    );

    const comment = row(soup, 'Penny').getByRole('textbox', { name: `Penny's comment on ${SOUP}` });
    await comment.fill('Crema needed more lime');
    await comment.press('Tab'); // leaving the field saves at once

    await expect(row(soup, 'Penny').getByRole('status')).toHaveText('Not saved. Try again.');
    await expect(row(soup, 'Penny').getByRole('alert')).toBeVisible();
    await expect(comment).toHaveValue('');
    expect(await storedFeedback(page, 'c-15')).toBeUndefined();
  });

  test('a failed save goes back to the last one that worked', async ({ page }) => {
    const soup = await openSoupSheet(page);
    await rate(soup, 'Penny', 3);
    await expect(row(soup, 'Penny').getByRole('status')).toHaveText('Saved');

    await page.route(FEEDBACK, (route) =>
      route.request().method() === 'PUT' ? route.fulfill(serverError) : route.continue(),
    );
    await stars(soup, 'Penny').getByRole('button', { name: '5 stars', exact: true }).click();

    await expect(row(soup, 'Penny').getByRole('status')).toHaveText('Not saved. Try again.');
    await expect(
      stars(soup, 'Penny').getByRole('button', { name: '3 stars, tap to clear' }),
    ).toBeVisible();
    expect((await storedFeedback(page, 'c-15'))?.stars).toBe(3);
  });

  test('a failed save does not undo a later one that worked', async ({ page }) => {
    const soup = await openSoupSheet(page);
    // Hold the first save, then fail it; let every later save through.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let puts = 0;
    await page.route(FEEDBACK, async (route) => {
      if (route.request().method() !== 'PUT') return route.continue();
      if (++puts > 1) return route.continue();
      await held;
      await route.fulfill(serverError);
    });

    await rate(soup, 'Penny', 3);
    await rate(soup, 'Penny', 4); // queued behind the first save
    release();

    // The second save reaches the server, and the sheet agrees with it.
    await expect.poll(async () => (await storedFeedback(page, 'c-15'))?.stars).toBe(4);
    await expect(row(soup, 'Penny').getByRole('status')).toHaveText('Saved');
    await expect(
      stars(soup, 'Penny').getByRole('button', { name: '4 stars, tap to clear' }),
    ).toBeVisible();
  });
});
