import { defineConfig } from '@playwright/test';
import { E2E } from './e2e/env';

/**
 * End-to-end tests in a real browser against backend and web in dev mode, on their
 * own ports (4100, 3100) and their own database (E2E_DATABASE_URL), so they do not
 * get in the way of a running dev setup. Locally: npm run test:db, then npm run test:e2e.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  fullyParallel: false,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: E2E.webUrl,
    locale: 'de-CH',
    timezoneId: 'Europe/Zurich',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      // Migrations first: the backend reads its settings table at start.
      command: 'npx prisma migrate deploy && npx tsx src/server.ts',
      cwd: 'apps/backend',
      url: `${E2E.apiUrl}/api/health`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: E2E.backendEnv,
    },
    {
      command: `npx next dev -p ${E2E.webPort} -H 127.0.0.1`,
      cwd: 'apps/web',
      url: E2E.webUrl,
      timeout: 240_000,
      reuseExistingServer: false,
      env: { INTERNAL_API_URL: E2E.apiUrl, NEXT_TELEMETRY_DISABLED: '1' },
    },
  ],
});
