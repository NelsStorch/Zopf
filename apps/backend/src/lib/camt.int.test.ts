import { beforeEach, describe, expect, it } from 'vitest';
import { orderNumber } from '@zopf/shared';
import { prisma } from './prisma.js';
import { config } from './config.js';
import { paymentReference } from './invoice.js';
import { applyBankPayments, matchBankEntries, parseCamt } from './camt.js';
import { resetDb } from '../../test/db.js';
import { confirmedOrders } from '../../test/fixtures.js';

beforeEach(resetDb);

/** A minimal camt.054 with one entry and several transactions, as Swiss banks send it. */
function camt054(txs: { amount: string; ref?: string; ustrd?: string; name?: string; id: string }[], dbit = false) {
  const details = txs
    .map(
      (t) => `<TxDtls><Refs><AcctSvcrRef>${t.id}</AcctSvcrRef></Refs><Amt Ccy="CHF">${t.amount}</Amt><CdtDbtInd>CRDT</CdtDbtInd>
        <RltdPties><Dbtr><Pty><Nm>${t.name ?? 'Erika Muster'}</Nm></Pty></Dbtr></RltdPties>
        <RmtInf>${t.ustrd ? `<Ustrd>${t.ustrd}</Ustrd>` : ''}${t.ref ? `<Strd><CdtrRefInf><Ref>${t.ref}</Ref></CdtrRefInf></Strd>` : ''}</RmtInf></TxDtls>`
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.054.001.08"><BkToCstmrDbtCdtNtfctn><GrpHdr><MsgId>1</MsgId></GrpHdr>
<Ntfctn><Id>n1</Id><Ntry><Amt Ccy="CHF">99.00</Amt><CdtDbtInd>${dbit ? 'DBIT' : 'CRDT'}</CdtDbtInd><BookgDt><Dt>2027-11-20</Dt></BookgDt>
<NtryDtls>${details}</NtryDtls></Ntry></Ntfctn></BkToCstmrDbtCdtNtfctn></Document>`;
}

describe('camt.054', () => {
  it('reads credits with reference, payer and booking day; skips debits', () => {
    const credits = parseCamt(camt054([{ amount: '16.00', ref: 'RF18 5390 0754 7034', id: 'T1' }]));
    expect(credits).toEqual([
      expect.objectContaining({
        amountRappen: 1600,
        currency: 'CHF',
        bookedAt: '2027-11-20',
        reference: 'RF18539007547034',
        debtor: 'Erika Muster',
        key: 'tx:T1',
      }),
    ]);
    expect(parseCamt(camt054([{ amount: '16.00', id: 'T2' }], true))).toEqual([]);
    expect(() => parseCamt('<html></html>')).toThrow();
  });

  it('matches by reference and by order number, flags low and double payments, books on the booking day', async () => {
    const { campaign, orders } = await confirmedOrders(4, { paymentMethod: 'QR_INVOICE' });
    const ref = (i: number) =>
      paymentReference(config.bankAccount!.iban, orders[i].id, orderNumber(campaign.orderPrefix, orders[i].number!));
    await prisma.order.update({ where: { id: orders[3].id }, data: { paymentStatus: 'PAID', paidVia: 'BANK', paidAt: new Date() } });

    const credits = parseCamt(
      camt054([
        { amount: '16.00', ref: ref(0), id: 'A' },
        { amount: '20.00', ustrd: `Zopf ${orderNumber(campaign.orderPrefix, orders[1].number!)}`, id: 'B' },
        { amount: '10.00', ref: ref(2), id: 'C' },
        { amount: '16.00', ref: ref(3), id: 'D' },
        { amount: '16.00', ref: ref(0), id: 'E' },
        { amount: '5.00', ustrd: 'Spende', id: 'F' },
      ])
    );
    const entries = await matchBankEntries(campaign.id, credits);
    expect(entries.map((e) => e.status)).toEqual(['match', 'match', 'amount_differs', 'already_paid', 'duplicate', 'unknown']);

    const booked = await applyBankPayments(
      campaign.id,
      entries.filter((e) => e.status === 'match').map((e) => ({ orderId: e.order!.id, bookedAt: e.bookedAt }))
    );
    expect(booked).toBe(2);
    const paid = await prisma.order.findUniqueOrThrow({ where: { id: orders[0].id } });
    expect(paid).toMatchObject({ paymentStatus: 'PAID', paidVia: 'BANK' });
    expect(paid.paidAt?.toISOString().slice(0, 10)).toBe('2027-11-20');
    // Booking again changes nothing.
    expect(await applyBankPayments(campaign.id, [{ orderId: orders[0].id, bookedAt: null }])).toBe(0);
  });
});
