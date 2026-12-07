import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from './prisma.js';
import { reminderStatus, startReminderRun, workReminderRuns } from './reminders.js';
import { tryLease } from './jobs.js';
import { log, openCampaign, resetDb } from '../../test/db.js';

beforeEach(resetDb);

async function contacts(n: number) {
  for (let i = 1; i <= n; i++) {
    await prisma.reminderContact.create({
      data: { email: `interessiert${i}@example.ch`, confirmedAt: new Date(), unsubscribeTokenHash: `hash-${i}` },
    });
  }
}

async function untilDone(campaignId: number) {
  for (let i = 0; i < 200; i++) {
    const status = await reminderStatus(campaignId);
    if (!status.running) return status;
    await workReminderRuns(log, 0);
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('Versand wurde nicht fertig');
}

describe('reminder runs', () => {
  it('sends once to everyone not yet reminded and records the run', async () => {
    const { campaign } = await openCampaign();
    await contacts(5);
    expect(await startReminderRun(campaign.id, null, log)).toBe(5);
    const status = await untilDone(campaign.id);
    expect(status).toMatchObject({ contacts: 5, reminded: 5, pending: 0, sent: 5, failed: 0, stopReason: null });
    // Fresh unsubscribe link per mail.
    const hashes = (await prisma.reminderContact.findMany()).map((c) => c.unsubscribeTokenHash);
    expect(hashes.every((h) => !h.startsWith('hash-'))).toBe(true);
  });

  it('a second start while one runs is refused', async () => {
    const { campaign } = await openCampaign();
    await contacts(3);
    // Another replica holds the lease, so the run stays open.
    await tryLease('reminder-run', 60_000, 'other-pod');
    await startReminderRun(campaign.id, null, log);
    await expect(startReminderRun(campaign.id, null, log)).rejects.toMatchObject({ code: 'reminder_running' });
    expect((await reminderStatus(campaign.id)).running).toBe(true);
  });

  it('while another replica holds the lease, this one sends nothing', async () => {
    const { campaign } = await openCampaign();
    await contacts(3);
    await tryLease('reminder-run', 60_000, 'other-pod');
    await startReminderRun(campaign.id, null, log);
    await workReminderRuns(log, 0);
    expect((await reminderStatus(campaign.id)).sent).toBe(0);
  });

  it('two workers at once never remind a contact twice', async () => {
    const { campaign } = await openCampaign();
    await contacts(20);
    await tryLease('reminder-run', 60_000, 'other-pod');
    await startReminderRun(campaign.id, null, log);
    await prisma.jobLease.deleteMany();
    await Promise.all([workReminderRuns(log, 0), workReminderRuns(log, 0)]);
    const status = await untilDone(campaign.id);
    expect(status.sent).toBe(20);
    expect(await prisma.reminderContact.count({ where: { remindedCampaignId: campaign.id } })).toBe(20);
  });

  it('stops with a reason when the campaign closes meanwhile', async () => {
    const { campaign } = await openCampaign();
    await contacts(2);
    await tryLease('reminder-run', 60_000, 'other-pod');
    await startReminderRun(campaign.id, null, log);
    await prisma.campaign.update({ where: { id: campaign.id }, data: { status: 'CLOSED' } });
    await prisma.jobLease.deleteMany();
    const status = await untilDone(campaign.id);
    expect(status.stopReason).toBe('campaign_closed');
    expect(status.sent).toBe(0);
  });
});
