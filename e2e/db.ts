import crypto from 'crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { E2E } from './env';

if (!/test/i.test(E2E.databaseUrl)) throw new Error('E2E_DATABASE_URL muss auf eine Testdatenbank zeigen (Name mit "test").');

export const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: E2E.databaseUrl }) });

export const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
export const newToken = () => {
  const token = crypto.randomBytes(24).toString('base64url');
  return { token, hash: hashToken(token) };
};

/** Same derivation as apps/backend/src/lib/route-links.ts. */
export function releaseRouteToken(routeId: number, releasedAt: Date): string {
  return crypto.createHmac('sha256', E2E.jwtSecret).update(`route:${routeId}:${releasedAt.getTime()}`).digest('base64url').slice(0, 32);
}
