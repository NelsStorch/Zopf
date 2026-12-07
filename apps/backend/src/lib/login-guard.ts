import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';

/**
 * Counts failed logins under a key and locks the key once there are too many
 * within the window. In the database (login_throttles), so the count holds over
 * all backend replicas and survives a restart. The key is stored as a hash
 * together with the counter's name: no IP address in plain text.
 *
 * Timestamps are UTC without time zone (Prisma default), hence timezone('UTC', now()).
 */
export function failureCounter(name: string, max: number, windowMs: number, lockMs: number) {
  const keyOf = (key: string) => createHash('sha256').update(`${name}|${key}`).digest('hex');

  return {
    /** Milliseconds until the key is free again, 0 when it is not locked. */
    async lockedFor(key: string): Promise<number> {
      const rows = await prisma.$queryRaw<{ rest: number | null }[]>`
        SELECT EXTRACT(EPOCH FROM ("lockedUntil" - timezone('UTC', now()))) * 1000 AS rest
        FROM login_throttles WHERE key = ${keyOf(key)}`;
      const rest = Number(rows[0]?.rest ?? 0);
      return rest > 0 ? Math.ceil(rest) : 0;
    },

    /** One more failure; starts a new window when the old one has run out. */
    async record(key: string): Promise<void> {
      const now = Prisma.sql`timezone('UTC', now())`;
      const lockUntil = Prisma.sql`${now} + ${lockMs} * interval '1 millisecond'`;
      // The window or an earlier lock has run out: count anew from this failure.
      const expired = Prisma.sql`(login_throttles."firstAt" < ${now} - ${windowMs} * interval '1 millisecond'
        OR login_throttles."lockedUntil" < ${now})`;
      const next = Prisma.sql`(CASE WHEN ${expired} THEN 1 ELSE login_throttles.count + 1 END)`;
      await prisma.$executeRaw`
        INSERT INTO login_throttles (key, count, "firstAt", "lockedUntil")
        VALUES (${keyOf(key)}, 1, ${now}, CASE WHEN 1 >= ${max} THEN ${lockUntil} END)
        ON CONFLICT (key) DO UPDATE SET
          count = ${next},
          "firstAt" = CASE WHEN ${expired} THEN ${now} ELSE login_throttles."firstAt" END,
          "lockedUntil" = CASE
            WHEN ${next} >= ${max} THEN ${lockUntil}
            WHEN ${expired} THEN NULL
            ELSE login_throttles."lockedUntil" END`;
    },

    /** A successful login forgets the failures. */
    async clear(key: string): Promise<void> {
      await prisma.loginThrottle.deleteMany({ where: { key: keyOf(key) } });
    },
  };
}
