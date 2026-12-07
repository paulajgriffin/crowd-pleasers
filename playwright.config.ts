import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the real server by default: `pnpm dev` with
 * E2E=1 (test reset route, canned outbound fetches) on its own data directory.
 * `E2E_API=fake pnpm e2e` runs the same specs against the fake Api instead.
 */
const API = process.env.E2E_API === 'fake' ? 'fake' : 'http';

// Ports are derived from the checkout path so parallel agent worktrees never
// share an e2e server. Override with E2E_WEB_PORT / E2E_SERVER_PORT.
function pathOffset(path: string): number {
  let h = 0;
  for (const ch of path) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 500;
}
const offset = pathOffset(process.cwd());
const WEB_PORT = Number(process.env.E2E_WEB_PORT) || 5200 + offset;
const SERVER_PORT = Number(process.env.E2E_SERVER_PORT) || 8800 + offset;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'phone',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: false,
      },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer:
    API === 'fake'
      ? {
          command: 'pnpm dev:web',
          url: `http://localhost:${WEB_PORT}`,
          env: { WEB_PORT: String(WEB_PORT), VITE_API: 'fake' },
          reuseExistingServer: false,
          timeout: 60_000,
          stdout: 'ignore',
          stderr: 'pipe',
        }
      : {
          command: 'pnpm dev',
          // Through the proxy, so the run waits for the API server too.
          url: `http://localhost:${WEB_PORT}/api/bootstrap`,
          env: {
            WEB_PORT: String(WEB_PORT),
            PORT: String(SERVER_PORT),
            VITE_API: 'http',
            E2E: '1',
            DATA_DIR: 'data/e2e',
          },
          reuseExistingServer: false,
          timeout: 60_000,
          stdout: 'ignore',
          stderr: 'pipe',
        },
});
