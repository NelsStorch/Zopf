import { execSync } from 'child_process';
import path from 'path';

/**
 * Brings the test database up to date with the migrations (so the tests also check
 * that they apply cleanly). No reset: every test empties the tables itself (test/db.ts).
 */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL || 'postgresql://zopf:zopf@localhost:55432/zopf_test';
  if (!/test/i.test(url)) throw new Error('TEST_DATABASE_URL muss auf eine Testdatenbank zeigen (Name mit "test").');
  execSync('npx prisma migrate deploy', {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
}
