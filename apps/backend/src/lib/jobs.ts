import os from 'os';
import { randomBytes } from 'crypto';
import type { FastifyBaseLogger } from 'fastify';
import { prisma } from './prisma.js';

/**
 * Background jobs with several backend replicas: a job runs only on the replica
 * that holds its lease (table job_leases). A lease ends by itself after its time,
 * so a replica that dies does not block the job for longer than that.
 *
 * Timestamps in the database are UTC without time zone (Prisma default), hence
 * timezone('UTC', now()) in the SQL below.
 */

/** This process; the same replica renews its own lease. */
export const HOLDER = `${os.hostname()}-${process.pid}-${randomBytes(3).toString('hex')}`;

/**
 * Takes or renews the lease `name` for `ms` milliseconds. True when this
 * process holds it now; false when another one holds it and it has not run out.
 */
export async function tryLease(name: string, ms: number, holder = HOLDER): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ name: string }[]>`
    INSERT INTO job_leases (name, holder, "lockedUntil")
    VALUES (${name}, ${holder}, timezone('UTC', now()) + ${ms} * interval '1 millisecond')
    ON CONFLICT (name) DO UPDATE
      SET holder = EXCLUDED.holder, "lockedUntil" = EXCLUDED."lockedUntil"
      WHERE job_leases."lockedUntil" < timezone('UTC', now()) OR job_leases.holder = EXCLUDED.holder
    RETURNING name`;
  return rows.length > 0;
}

/** Gives the lease up early (only if this process holds it). */
export async function releaseLease(name: string, holder = HOLDER): Promise<void> {
  await prisma.$executeRaw`DELETE FROM job_leases WHERE name = ${name} AND holder = ${holder}`;
}

/**
 * Runs `job` about every `leaseMs` on exactly one replica. Every replica checks
 * every `tickMs`; whoever gets the lease runs the job and keeps the lease until it
 * runs out, so the next run is `leaseMs` later at the earliest, whichever replica
 * does it. The first check is a minute after start.
 */
export function scheduleExclusive(
  name: string,
  { tickMs, leaseMs }: { tickMs: number; leaseMs: number },
  job: () => Promise<unknown>,
  log: FastifyBaseLogger
) {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      // A fresh holder per try: the lease must run out first, not be renewed by its own replica.
      if (await tryLease(name, leaseMs, `${HOLDER}:${Date.now()}`)) await job();
    } catch (err) {
      log.error({ err, job: name }, 'Hintergrundjob fehlgeschlagen');
    } finally {
      busy = false;
    }
  };
  setTimeout(tick, 60_000).unref();
  setInterval(tick, tickMs).unref();
}
