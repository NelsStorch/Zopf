/** Shared by playwright.config.ts and the tests. Only example values: the repository is public. */
const databaseUrl = process.env.E2E_DATABASE_URL || 'postgresql://zopf:zopf@localhost:55432/zopf_e2e_test';
const apiPort = 4100;
const webPort = 3100;
const webUrl = `http://127.0.0.1:${webPort}`;
const jwtSecret = 'e2e-secret-with-at-least-32-characters-ok';

export const E2E = {
  databaseUrl,
  apiPort,
  webPort,
  webUrl,
  apiUrl: `http://127.0.0.1:${apiPort}`,
  jwtSecret,
  admin: { username: 'e2e-admin', password: 'e2e-Passwort-123' },
  backendEnv: {
    DATABASE_URL: databaseUrl,
    PORT: String(apiPort),
    JWT_SECRET: jwtSecret,
    PUBLIC_URL: webUrl,
    MAIL_ENV_LABEL: 'E2E',
    MAIL_PACING_MS: '0',
    LOG_LEVEL: 'warn',
    LEGAL_POSTAL_ADDRESS: 'Verein Muster, Musterweg 1, 8000 Musterhausen',
    // Example account from the SIX implementation guidelines (not a real account).
    PAYMENT_IBAN: 'CH58 0079 1123 0008 8901 2',
    PAYMENT_CREDITOR_NAME: 'Verein Muster',
    PAYMENT_CREDITOR_ZIP: '8000',
    PAYMENT_CREDITOR_CITY: 'Musterhausen',
  },
};
