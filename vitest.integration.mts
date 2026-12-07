import { defineConfig } from 'vitest/config';

// Integration tests against a real PostgreSQL (TEST_DATABASE_URL). The database is
// reset and migrated once before the run (apps/backend/test/global-setup.ts) and
// emptied before every test. Locally: npm run test:db, then npm run test:integration.
const url = process.env.TEST_DATABASE_URL || 'postgresql://zopf:zopf@localhost:55432/zopf_test';

export default defineConfig({
  test: {
    include: ['apps/backend/src/**/*.int.test.ts'],
    environment: 'node',
    globalSetup: ['apps/backend/test/global-setup.ts'],
    // One database for all files: run them one after the other.
    fileParallelism: false,
    testTimeout: 20_000,
    env: {
      DATABASE_URL: url,
      JWT_SECRET: 'test-secret-with-at-least-32-characters-ok',
      TZ: 'Europe/Zurich',
      PUBLIC_URL: 'https://zopf.example.ch',
      MAIL_PACING_MS: '0',
      LOG_LEVEL: 'silent',
      LEGAL_POSTAL_ADDRESS: 'Verein Muster, Musterweg 1, 8000 Musterhausen',
      // Example account from the SIX implementation guidelines (not a real account).
      PAYMENT_IBAN: 'CH58 0079 1123 0008 8901 2',
      PAYMENT_CREDITOR_NAME: 'Verein Muster',
      PAYMENT_CREDITOR_ZIP: '8000',
      PAYMENT_CREDITOR_CITY: 'Musterhausen',
    },
  },
});
