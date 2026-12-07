import type { FastifyBaseLogger } from 'fastify';
import { Prisma } from '@prisma/client';
import type { Locale, ReminderStatus } from '@zopf/shared';
import { prisma } from './prisma.js';
import { config } from './config.js';
import { sendMail } from './mail.js';
import { reminderMail } from './mail-templates.js';
import { hashToken, newToken } from './tokens.js';
import { releaseLease, tryLease } from './jobs.js';

/**
 * "Remind me before the next campaign": everyone who ticked it with an order
 * and confirmed that order (which proves the address) gets exactly one mail per
 * campaign. 90 days after it, the contact is deleted (retention.ts): the consent
 * was for one reminder. Whoever orders again and ticks the box is back on the list.
 */

export class ReminderError extends Error {
  constructor(
    public code: string,
    public status = 409
  ) {
    super(code);
  }
}

const unsubscribeUrl = (token: string) => `${config.publicUrl}/abmelden/${token}`;
const orderUrl = () => `${config.publicUrl}/bestellen`;

async function openCampaign(campaignId: number) {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) throw new ReminderError('not_found', 404);
  if (campaign.status !== 'OPEN') throw new ReminderError('campaign_closed');
  // Advertising mail without the sender's postal address is not allowed.
  if (!config.brand.postalAddress) throw new ReminderError('no_postal_address');
  return campaign;
}

export async function reminderStatus(campaignId: number): Promise<ReminderStatus> {
  const [contacts, reminded, run] = await Promise.all([
    prisma.reminderContact.count({ where: { confirmedAt: { not: null } } }),
    prisma.reminderContact.count({ where: { confirmedAt: { not: null }, remindedCampaignId: campaignId } }),
    prisma.reminderRun.findFirst({ where: { campaignId }, orderBy: { id: 'desc' } }),
  ]);
  return {
    contacts,
    reminded,
    pending: contacts - reminded,
    running: run !== null && run.finishedAt === null,
    sent: run?.sent ?? 0,
    failed: run?.failed ?? 0,
    stopReason: run?.stopReason ?? null,
  };
}

/** The mail as the contacts get it (unsubscribe link without a real token). */
export async function reminderPreview(campaignId: number, locale: Locale) {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) throw new ReminderError('not_found', 404);
  return reminderMail('', locale, campaign, { order: orderUrl(), unsubscribe: unsubscribeUrl('vorschau') });
}

export async function sendReminderTest(campaignId: number, to: string, locale: Locale, log: FastifyBaseLogger) {
  const campaign = await openCampaign(campaignId);
  const mail = reminderMail(to, locale, campaign, { order: orderUrl(), unsubscribe: unsubscribeUrl('testmail') });
  await sendMail({ ...mail, subject: `[Test] ${mail.subject}` }, log);
}

/**
 * Starts sending the reminder to everyone not yet reminded for this campaign.
 * The run is a row in reminder_runs (at most one open per campaign); the worker
 * below sends it on whichever replica holds the lease. Returns the number of
 * contacts waiting.
 */
export async function startReminderRun(campaignId: number, userId: number | null, log: FastifyBaseLogger): Promise<number> {
  await openCampaign(campaignId);
  const pending = await prisma.reminderContact.count({ where: pendingFor(campaignId) });
  try {
    await prisma.reminderRun.create({ data: { campaignId, userId } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw new ReminderError('reminder_running');
    throw err;
  }
  void workReminderRuns(log);
  return pending;
}

const pendingFor = (campaignId: number) => ({
  confirmedAt: { not: null },
  OR: [{ remindedCampaignId: null }, { remindedCampaignId: { not: campaignId } }],
});

const LEASE = 'reminder-run';
/** Longer than one mail may take; a replica that dies hands the run over after this. */
const LEASE_MS = 2 * 60_000;
let working = false;

/**
 * Takes the next contact of the run and marks it as reminded in the same step
 * (FOR UPDATE SKIP LOCKED), before the mail goes out: a contact gets at most one
 * reminder per campaign, even if a replica dies between claiming and sending.
 */
async function claimContact(campaignId: number, unsubscribeHash: string) {
  const rows = await prisma.$queryRaw<{ id: number; email: string; locale: string }[]>`
    UPDATE reminder_contacts
    SET "remindedCampaignId" = ${campaignId}, "lastRemindedAt" = timezone('UTC', now()), "unsubscribeTokenHash" = ${unsubscribeHash}
    WHERE id = (
      SELECT id FROM reminder_contacts
      WHERE "confirmedAt" IS NOT NULL AND ("remindedCampaignId" IS NULL OR "remindedCampaignId" <> ${campaignId})
      ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    RETURNING id, email, locale`;
  return rows[0] ?? null;
}

async function finishRun(runId: number, stopReason: string | null) {
  await prisma.reminderRun.update({ where: { id: runId }, data: { finishedAt: new Date(), stopReason } });
}

/**
 * Works through open runs, with a pause between mails (MAIL_PACING_MS, default
 * 1.5 s) so the mail server does not take the club for a spammer. Each mail gets
 * a fresh unsubscribe link (only its hash is stored). Every replica calls this
 * now and then (scheduleReminderRuns); only the one with the lease sends.
 */
/** Pause between two mails; MAIL_PACING_MS=0 switches it off (tests), unset or invalid means 1.5 s. */
function pacing(): number {
  const value = Number(process.env.MAIL_PACING_MS);
  return process.env.MAIL_PACING_MS && Number.isFinite(value) && value >= 0 ? value : 1500;
}

export async function workReminderRuns(log: FastifyBaseLogger, pause = pacing()): Promise<void> {
  if (working) return;
  working = true;
  try {
    for (;;) {
      const run = await prisma.reminderRun.findFirst({ where: { finishedAt: null }, orderBy: { id: 'asc' } });
      if (!run) return;
      if (!(await tryLease(LEASE, LEASE_MS))) return;

      let campaign: Awaited<ReturnType<typeof openCampaign>>;
      try {
        campaign = await openCampaign(run.campaignId);
      } catch (err) {
        await finishRun(run.id, err instanceof ReminderError ? err.code : 'error');
        continue;
      }

      for (;;) {
        // Renew the lease; if another replica took over meanwhile, stop here.
        if (!(await tryLease(LEASE, LEASE_MS))) return;
        const current = await prisma.reminderRun.findUnique({ where: { id: run.id } });
        if (!current || current.finishedAt) break;
        const unsubscribe = newToken();
        const contact = await claimContact(run.campaignId, unsubscribe.hash);
        if (!contact) {
          await finishRun(run.id, null);
          log.info({ campaignId: run.campaignId, sent: current.sent, failed: current.failed }, 'Erinnerungen versendet');
          break;
        }
        try {
          const locale: Locale = contact.locale === 'en' ? 'en' : 'de';
          await sendMail(
            reminderMail(contact.email, locale, campaign, { order: orderUrl(), unsubscribe: unsubscribeUrl(unsubscribe.token) }),
            log
          );
          await prisma.reminderRun.update({ where: { id: run.id }, data: { sent: { increment: 1 } } });
        } catch (err) {
          await prisma.reminderRun.update({ where: { id: run.id }, data: { failed: { increment: 1 } } });
          log.warn({ err: (err as Error).message }, 'Erinnerung nicht gesendet');
        }
        if (pause > 0) await new Promise((r) => setTimeout(r, pause));
      }
    }
  } finally {
    working = false;
    await releaseLease(LEASE).catch(() => undefined);
  }
}

/** Every replica looks for open runs every 15 seconds, so a run goes on after a restart. */
export function scheduleReminderRuns(log: FastifyBaseLogger) {
  setInterval(() => workReminderRuns(log).catch((err) => log.error({ err }, 'Erinnerungsversand fehlgeschlagen')), 15_000).unref();
}

/** Unsubscribe link: deletes the contact. Unknown tokens are fine too (already gone). */
export async function unsubscribe(token: string): Promise<void> {
  await prisma.reminderContact.deleteMany({ where: { unsubscribeTokenHash: hashToken(token) } });
}
