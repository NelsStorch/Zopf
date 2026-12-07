import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from './prisma.js';
import { releaseLease, tryLease } from './jobs.js';
import { failureCounter } from './login-guard.js';
import { applyRetention } from './retention.js';
import { resetDb } from '../../test/db.js';

beforeEach(resetDb);

describe('job leases', () => {
  it('only one holder at a time; the holder can renew', async () => {
    expect(await tryLease('job', 60_000, 'pod-a')).toBe(true);
    expect(await tryLease('job', 60_000, 'pod-b')).toBe(false);
    expect(await tryLease('job', 60_000, 'pod-a')).toBe(true);
  });

  it('an expired lease goes to the next one', async () => {
    expect(await tryLease('job', 1, 'pod-a')).toBe(true);
    await new Promise((r) => setTimeout(r, 20));
    expect(await tryLease('job', 60_000, 'pod-b')).toBe(true);
  });

  it('release frees it, but only for the holder', async () => {
    await tryLease('job', 60_000, 'pod-a');
    await releaseLease('job', 'pod-b');
    expect(await tryLease('job', 60_000, 'pod-b')).toBe(false);
    await releaseLease('job', 'pod-a');
    expect(await tryLease('job', 60_000, 'pod-b')).toBe(true);
  });

  it('parallel tries from many "replicas": exactly one wins', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => tryLease('race', 60_000, `pod-${i}`)));
    expect(results.filter(Boolean)).toHaveLength(1);
  });
});

describe('login lock in the database', () => {
  it('locks after too many failures, shared by every instance of the counter', async () => {
    const a = failureCounter('t', 3, 60_000, 10_000);
    const b = failureCounter('t', 3, 60_000, 10_000);
    await a.record('ip|user');
    await b.record('ip|user');
    expect(await a.lockedFor('ip|user')).toBe(0);
    await a.record('ip|user');
    const rest = await b.lockedFor('ip|user');
    expect(rest).toBeGreaterThan(9_000);
    expect(rest).toBeLessThanOrEqual(10_000);
  });

  it('counts anew after the window and after a successful login', async () => {
    const counter = failureCounter('w', 2, 30, 10_000);
    await counter.record('k');
    await new Promise((r) => setTimeout(r, 60));
    await counter.record('k');
    expect(await counter.lockedFor('k')).toBe(0);
    await counter.clear('k');
    await counter.record('k');
    expect(await counter.lockedFor('k')).toBe(0);
  });

  it('a lock that ran out starts a fresh count', async () => {
    const counter = failureCounter('l', 2, 60_000, 30);
    await counter.record('k');
    await counter.record('k');
    expect(await counter.lockedFor('k')).toBeGreaterThan(0);
    await new Promise((r) => setTimeout(r, 60));
    expect(await counter.lockedFor('k')).toBe(0);
    await counter.record('k');
    expect(await counter.lockedFor('k')).toBe(0);
  });

  it('stores no plain key', async () => {
    await failureCounter('p', 5, 60_000, 60_000).record('203.0.113.7|admin');
    const rows = await prisma.loginThrottle.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].key).not.toContain('203.0.113.7');
  });

  it('retention removes old counters', async () => {
    await prisma.loginThrottle.create({ data: { key: 'old', count: 1, firstAt: new Date(Date.now() - 3 * 86_400_000) } });
    await prisma.loginThrottle.create({ data: { key: 'new', count: 1 } });
    const result = await applyRetention();
    expect(result.logins).toBe(1);
    expect((await prisma.loginThrottle.findMany()).map((r) => r.key)).toEqual(['new']);
  });
});
