/**
 * Every spec imports `test` and `expect` from here instead of @playwright/test.
 * Against the real server, each test starts by resetting it to the fixtures
 * (POST /api/__test/reset, available only with E2E=1), the same starting point
 * the fake gives on every page load.
 */
import { expect, test as base } from '@playwright/test';

export * from '@playwright/test';

export const test = base.extend<{ freshData: void }>({
  freshData: [
    async ({ request }, use) => {
      if (process.env.E2E_API !== 'fake') {
        const res = await request.post('/api/__test/reset');
        expect(res.ok(), 'reset the test server').toBe(true);
      }
      await use();
    },
    { auto: true },
  ],
});
