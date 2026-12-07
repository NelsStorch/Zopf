import { beforeEach, describe, expect, it } from 'vitest';
import type { OrderCreate } from '@zopf/shared';
import { prisma } from './prisma.js';
import { newToken } from './tokens.js';
import { cancelOrder, changeOrder, confirmOrder, createOrder, deleteExpiredOrders, loadPublicOrder, OrderError } from './orders.js';
import { loadPublicCampaign } from './campaigns.js';
import { directoryAddress, log, openCampaign, resetDb } from '../../test/db.js';

beforeEach(resetDb);

async function order(sizeId: number, quantity: number, n = 1, extra: Partial<OrderCreate> = {}) {
  const input: OrderCreate = {
    items: [{ sizeId, quantity }],
    donationRappen: 0,
    address: await directoryAddress(n),
    customerName: 'Erika Muster',
    phone: null,
    notes: null,
    paymentMethod: 'ON_DELIVERY',
    reminderOptIn: false,
    locale: 'de',
    email: `kunde${n}@example.ch`,
    consent: true,
    ...extra,
  };
  await createOrder(input, log);
  return prisma.order.findFirstOrThrow({ where: { email: input.email }, orderBy: { id: 'desc' } });
}

/** The confirmation link only exists in the mail: give the order a known one. */
async function confirm(orderId: number) {
  const link = newToken();
  await prisma.order.update({ where: { id: orderId }, data: { confirmTokenHash: link.hash } });
  const result = await confirmOrder(link.token, log);
  return result.accessToken!;
}

describe('orders', () => {
  it('prices from the database, numbers at confirmation, adds the donation', async () => {
    const { small, large } = await openCampaign();
    const created = await order(small.id, 2, 1, {
      items: [
        { sizeId: small.id, quantity: 2 },
        { sizeId: large.id, quantity: 1 },
      ],
      donationRappen: 500,
    });
    expect(created.status).toBe('PENDING_CONFIRMATION');
    expect(created.number).toBeNull();
    expect(created.totalRappen).toBe(2 * 800 + 1200 + 500);

    const token = await confirm(created.id);
    const view = await loadPublicOrder(token);
    expect(view.number).toBe('ZOPF-T-0001');
    expect(view.editable).toBe(true);
  });

  it('a second confirmation click answers "already"', async () => {
    const { small } = await openCampaign();
    const created = await order(small.id, 1);
    const link = newToken();
    await prisma.order.update({ where: { id: created.id }, data: { confirmTokenHash: link.hash } });
    expect((await confirmOrder(link.token, log)).status).toBe('confirmed');
    expect((await confirmOrder(link.token, log)).status).toBe('already');
  });

  it('rejects addresses outside the delivery area', async () => {
    const { small } = await openCampaign();
    const outside = await prisma.address.create({
      data: { egaid: 42n, street: 'Weitweg', houseNumber: '9', zip: '9999', city: 'Fern', lat: 46, lng: 7, searchText: 'weitweg 9' },
    });
    await expect(order(small.id, 1, 1, { address: { kind: 'directory', addressId: outside.id } })).rejects.toMatchObject({
      code: 'address_outside',
    });
  });

  it('change and cancel until the deadline, with the new total', async () => {
    const { small, large } = await openCampaign();
    const created = await order(small.id, 1);
    const token = await confirm(created.id);
    const view = await loadPublicOrder(token);

    await changeOrder(
      token,
      {
        items: [{ sizeId: large.id, quantity: 3 }],
        donationRappen: 0,
        address: { kind: 'directory', addressId: view.address.addressId! },
        customerName: 'Erika Muster',
        phone: null,
        notes: 'Bitte klingeln',
        paymentMethod: 'ON_DELIVERY',
        reminderOptIn: false,
        locale: 'de',
      },
      log
    );
    expect((await loadPublicOrder(token)).totalRappen).toBe(3600);

    await cancelOrder(token, log);
    expect((await loadPublicOrder(token)).status).toBe('CANCELLED');
  });

  it('no changes after the deadline', async () => {
    const { small, campaign } = await openCampaign();
    const created = await order(small.id, 1);
    const token = await confirm(created.id);
    await prisma.campaign.update({ where: { id: campaign.id }, data: { orderDeadline: new Date(Date.now() - 1000) } });
    expect((await loadPublicOrder(token)).editable).toBe(false);
    await expect(cancelOrder(token, log)).rejects.toMatchObject({ code: 'not_editable' });
  });

  it('expired unconfirmed orders are deleted, confirmed ones stay', async () => {
    const { small } = await openCampaign();
    const pending = await order(small.id, 1, 1);
    const kept = await order(small.id, 1, 2);
    await confirm(kept.id);
    await prisma.order.update({ where: { id: pending.id }, data: { confirmExpiresAt: new Date(Date.now() - 1000) } });
    expect(await deleteExpiredOrders()).toBe(1);
    expect(await prisma.order.count()).toBe(1);
  });
});

describe('capacity per size', () => {
  it('counts confirmed and pending orders and refuses more than the limit', async () => {
    const { small } = await openCampaign({ maxQuantity: 5 });
    await order(small.id, 3, 1);
    await expect(order(small.id, 3, 2)).rejects.toMatchObject({ code: 'sold_out' });
    await order(small.id, 2, 3);

    const campaign = await loadPublicCampaign('de');
    expect(campaign!.products[0].sizes[0].remaining).toBe(0);
    expect(campaign!.products[0].sizes[1].remaining).toBeNull();
  });

  it('a change may keep the pieces the order already holds', async () => {
    const { small } = await openCampaign({ maxQuantity: 4 });
    const created = await order(small.id, 4);
    const token = await confirm(created.id);
    const view = await loadPublicOrder(token);
    const change = {
      donationRappen: 0,
      address: { kind: 'directory' as const, addressId: view.address.addressId! },
      customerName: 'Erika Muster',
      phone: null,
      notes: null,
      paymentMethod: 'ON_DELIVERY' as const,
      reminderOptIn: false,
      locale: 'de' as const,
    };
    await changeOrder(token, { ...change, items: [{ sizeId: small.id, quantity: 4 }] }, log);
    await expect(changeOrder(token, { ...change, items: [{ sizeId: small.id, quantity: 5 }] }, log)).rejects.toBeInstanceOf(OrderError);
  });

  it('two orders at the same time for the last pieces: only one gets through', async () => {
    const { small } = await openCampaign({ maxQuantity: 3 });
    const a1 = await directoryAddress(11);
    const a2 = await directoryAddress(12);
    const base = {
      donationRappen: 0,
      customerName: 'Erika Muster',
      phone: null,
      notes: null,
      paymentMethod: 'ON_DELIVERY' as const,
      reminderOptIn: false,
      locale: 'de' as const,
      consent: true as const,
      items: [{ sizeId: small.id, quantity: 2 }],
    };
    const results = await Promise.allSettled([
      createOrder({ ...base, address: a1, email: 'a@example.ch' }, log),
      createOrder({ ...base, address: a2, email: 'b@example.ch' }, log),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.order.count()).toBe(1);
  });
});
