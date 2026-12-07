import { createHash } from 'crypto';
import yauzl from 'yauzl';
import { XMLParser } from 'fast-xml-parser';
import { orderNumber, type BankEntry } from '@zopf/shared';
import { prisma } from './prisma.js';
import { config } from './config.js';
import { paymentReference } from './invoice.js';

/**
 * Matching payments from the bank file (camt.054, also camt.053) to orders. Every
 * QR invoice carries a structured reference (lib/invoice.ts): a QR reference with a
 * QR-IBAN, otherwise a creditor reference (RF...). The file is only read here; what
 * gets marked as paid is decided by the admin in a second step (applyBankPayments).
 */

/** One credit booking from the file, before matching. */
export interface CamtCredit {
  key: string;
  amountRappen: number;
  currency: string;
  bookedAt: string | null;
  reference: string | null;
  text: string | null;
  debtor: string | null;
}

const asArray = <T>(value: T | T[] | undefined | null): T[] =>
  value === undefined || value === null ? [] : Array.isArray(value) ? value : [value];

/** Text of a node that may come as plain value or as { '#text': ..., '@_Ccy': ... }. */
function text(node: unknown): string | null {
  if (node === undefined || node === null) return null;
  if (typeof node === 'object') return text((node as Record<string, unknown>)['#text']);
  const value = String(node).trim();
  return value === '' ? null : value;
}

function amount(node: unknown): { rappen: number; currency: string } | null {
  const value = text(node);
  if (value === null) return null;
  const currency = typeof node === 'object' && node ? String((node as Record<string, unknown>)['@_Ccy'] ?? 'CHF') : 'CHF';
  const rappen = Math.round(Number(value) * 100);
  return Number.isFinite(rappen) ? { rappen, currency } : null;
}

// biome-ignore lint/suspicious/noExplicitAny: parsed XML has no fixed shape; every value goes through text()/amount().
type XmlNode = Record<string, any>;

/** Reads all credit bookings (one per transaction detail) from a camt.053/054 document. */
export function parseCamt(xml: string): CamtCredit[] {
  const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, parseTagValue: false, processEntities: true });
  const doc = parser.parse(xml) as XmlNode;
  const root = doc?.Document;
  if (!root) throw new Error('not_camt');
  const reports: XmlNode[] = [
    ...asArray<XmlNode>(root.BkToCstmrDbtCdtNtfctn?.Ntfctn),
    ...asArray<XmlNode>(root.BkToCstmrStmt?.Stmt),
    ...asArray<XmlNode>(root.BkToCstmrAcctRpt?.Rpt),
  ];
  if (reports.length === 0 && !root.BkToCstmrDbtCdtNtfctn && !root.BkToCstmrStmt && !root.BkToCstmrAcctRpt) throw new Error('not_camt');

  const credits: CamtCredit[] = [];
  for (const report of reports) {
    for (const entry of asArray<XmlNode>(report.Ntry)) {
      if (text(entry.CdtDbtInd) !== 'CRDT') continue;
      if (text(entry.RvslInd) === 'true') continue;
      const bookedAt = text(entry.BookgDt?.Dt) ?? text(entry.BookgDt?.DtTm)?.slice(0, 10) ?? text(entry.ValDt?.Dt) ?? null;
      const entryRef = text(entry.AcctSvcrRef);
      const details = asArray<XmlNode>(entry.NtryDtls).flatMap((d) => asArray<XmlNode>(d.TxDtls));
      // An entry without details stands for one payment itself.
      const transactions = details.length > 0 ? details : [entry];
      transactions.forEach((tx, index) => {
        if (tx !== entry && text(tx.CdtDbtInd) === 'DBIT') return;
        const value = amount(tx.Amt) ?? amount(tx.AmtDtls?.TxAmt?.Amt) ?? (transactions.length === 1 ? amount(entry.Amt) : null);
        if (!value) return;
        const strd = asArray<XmlNode>(tx.RmtInf?.Strd);
        const reference = strd.map((s) => text(s.CdtrRefInf?.Ref)).find((r) => r) ?? null;
        const unstructured = asArray(tx.RmtInf?.Ustrd)
          .map((u) => text(u))
          .filter(Boolean)
          .join(' ');
        const debtor = text(tx.RltdPties?.Dbtr?.Nm) ?? text(tx.RltdPties?.Dbtr?.Pty?.Nm) ?? null;
        const txRef = text(tx.Refs?.AcctSvcrRef) ?? text(tx.Refs?.EndToEndId);
        const key =
          txRef && txRef !== 'NOTPROVIDED'
            ? `tx:${txRef}`
            : `h:${createHash('sha256')
                .update([entryRef, index, bookedAt, value.rappen, reference, unstructured].join('|'))
                .digest('hex')
                .slice(0, 24)}`;
        credits.push({
          key,
          amountRappen: value.rappen,
          currency: value.currency,
          bookedAt,
          reference: reference ? reference.replace(/\s+/g, '').toUpperCase() : null,
          text: unstructured || null,
          debtor,
        });
      });
    }
  }
  return credits;
}

/** The XML documents of an upload: the file itself, or every .xml inside a ZIP. */
export function camtDocuments(buffer: Buffer): Promise<string[]> {
  if (buffer.subarray(0, 2).toString('latin1') !== 'PK') return Promise.resolve([buffer.toString('utf-8')]);
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (err, zip) => {
      if (err || !zip) return reject(err ?? new Error('zip'));
      const docs: string[] = [];
      zip.on('entry', (entry: yauzl.Entry) => {
        if (!entry.fileName.toLowerCase().endsWith('.xml') || entry.uncompressedSize > 20 * 1024 * 1024) return zip.readEntry();
        zip.openReadStream(entry, (streamErr, stream) => {
          if (streamErr || !stream) return reject(streamErr ?? new Error('zip'));
          const chunks: Buffer[] = [];
          stream.on('data', (c: Buffer) => chunks.push(c));
          stream.on('end', () => {
            docs.push(Buffer.concat(chunks).toString('utf-8'));
            zip.readEntry();
          });
          stream.on('error', reject);
        });
      });
      zip.on('end', () => resolve(docs));
      zip.on('error', reject);
      zip.readEntry();
    });
  });
}

/**
 * Matches the credits to the QR-invoice orders of a campaign: first by structured
 * reference, then by the order number in the free text of the payment.
 */
export async function matchBankEntries(campaignId: number, credits: CamtCredit[]): Promise<BankEntry[]> {
  const account = config.bankAccount;
  const orders = await prisma.order.findMany({
    where: { campaignId, status: 'CONFIRMED', number: { not: null } },
    include: { campaign: { select: { orderPrefix: true } } },
  });
  const byReference = new Map<string, (typeof orders)[number]>();
  const byNumber = new Map<string, (typeof orders)[number]>();
  for (const order of orders) {
    const number = orderNumber(order.campaign.orderPrefix, order.number!);
    byNumber.set(number.replace(/[^A-Z0-9]/gi, '').toUpperCase(), order);
    if (account) byReference.set(paymentReference(account.iban, order.id, number), order);
  }

  const seen = new Set<string>();
  return credits.map((credit): BankEntry => {
    let order = credit.reference ? byReference.get(credit.reference) : undefined;
    if (!order && credit.text) {
      const compact = credit.text.replace(/[^A-Z0-9]/gi, '').toUpperCase();
      for (const [number, candidate] of byNumber) {
        if (compact.includes(number)) {
          order = candidate;
          break;
        }
      }
    }
    const base = {
      key: credit.key,
      amountRappen: credit.amountRappen,
      currency: credit.currency,
      bookedAt: credit.bookedAt,
      reference: credit.reference,
      text: credit.text,
      debtor: credit.debtor,
    };
    if (!order) return { ...base, status: 'unknown', order: null };
    const matched = {
      id: order.id,
      number: orderNumber(order.campaign.orderPrefix, order.number!),
      customerName: order.customerName,
      totalRappen: order.totalRappen,
    };
    let status: BankEntry['status'] = 'match';
    if (order.paymentStatus === 'PAID') status = 'already_paid';
    else if (seen.has(`o:${order.id}`)) status = 'duplicate';
    else if (credit.currency !== 'CHF' || credit.amountRappen < order.totalRappen) status = 'amount_differs';
    seen.add(`o:${order.id}`);
    return { ...base, status, order: matched };
  });
}

/** Marks the chosen orders as paid by bank, dated with the booking day. Paid ones stay as they are. */
export async function applyBankPayments(campaignId: number, items: { orderId: number; bookedAt: string | null }[]): Promise<number> {
  let updated = 0;
  for (const item of items) {
    const paidAt = item.bookedAt && /^\d{4}-\d{2}-\d{2}$/.test(item.bookedAt) ? new Date(`${item.bookedAt}T12:00:00Z`) : new Date();
    const { count } = await prisma.order.updateMany({
      where: { id: item.orderId, campaignId, status: 'CONFIRMED', paymentStatus: 'OPEN' },
      data: { paymentStatus: 'PAID', paidVia: 'BANK', paidAt },
    });
    updated += count;
  }
  return updated;
}
