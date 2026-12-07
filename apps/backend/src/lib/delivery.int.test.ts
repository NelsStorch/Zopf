import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from './prisma.js';
import { applyDeliveryEvents, notifyCustomers } from './delivery.js';
import { saveSettings, getSettings } from './settings.js';
import { log, resetDb } from '../../test/db.js';
import { confirmedOrders } from '../../test/fixtures.js';

beforeEach(resetDb);

const ev = (orderId: number, field: 'delivery' | 'payment' | 'note', value: string, at: string, id: string) => ({
  clientEventId: id,
  orderId,
  field,
  value,
  clientCreatedAt: at,
});

describe('delivery events', () => {
  it('applies a change once, however often it arrives', async () => {
    const { route, orders } = await confirmedOrders(1);
    const event = ev(orders[0].id, 'payment', 'CASH', '2026-01-01T08:00:00.000Z', 'phone-1-0001');
    await applyDeliveryEvents(route.id, [event]);
    await applyDeliveryEvents(route.id, [event, event]);
    expect(await prisma.deliveryEvent.count()).toBe(1);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orders[0].id } });
    expect(order).toMatchObject({ paymentStatus: 'PAID', paidVia: 'CASH' });
  });

  it('the later change wins, even if it arrives first', async () => {
    const { route, orders } = await confirmedOrders(1);
    const id = orders[0].id;
    await applyDeliveryEvents(route.id, [ev(id, 'delivery', 'DELIVERED', '2026-01-01T09:00:00.000Z', 'b')]);
    await applyDeliveryEvents(route.id, [ev(id, 'delivery', 'NOT_HOME', '2026-01-01T08:00:00.000Z', 'a')]);
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).deliveryStatus).toBe('DELIVERED');
    expect(await prisma.deliveryEvent.count()).toBe(2);
  });

  it("a bank payment is not the team's to undo", async () => {
    const { route, orders } = await confirmedOrders(1);
    const id = orders[0].id;
    await prisma.order.update({ where: { id }, data: { paymentStatus: 'PAID', paidVia: 'BANK', paidAt: new Date() } });
    await applyDeliveryEvents(route.id, [ev(id, 'payment', 'OPEN', '2026-01-01T08:00:00.000Z', 'x')]);
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).paidVia).toBe('BANK');
  });

  it('events for orders of another route change nothing', async () => {
    const { orders } = await confirmedOrders(1);
    const other = await prisma.route.create({ data: { campaignId: orders[0].campaignId, name: 'Andere', color: '#000000' } });
    const { accepted } = await applyDeliveryEvents(other.id, [ev(orders[0].id, 'delivery', 'DELIVERED', '2026-01-01T08:00:00.000Z', 'y')]);
    expect(accepted).toEqual(['y']);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orders[0].id } })).deliveryStatus).toBe('PENDING');
  });
});

describe('mails on delivery day', () => {
  it('"not at home" mails once by default, "delivered" only when switched on', async () => {
    const { orders } = await confirmedOrders(2);
    await prisma.order.update({ where: { id: orders[0].id }, data: { deliveryStatus: 'NOT_HOME', deliveryNote: 'Beim Nachbarn' } });
    await prisma.order.update({ where: { id: orders[1].id }, data: { deliveryStatus: 'DELIVERED' } });
    const ids = orders.map((o) => o.id);

    expect(await notifyCustomers(ids, log)).toBe(1);
    expect(await notifyCustomers(ids, log)).toBe(0);

    await saveSettings({ ...getSettings(), notifyDelivered: true });
    expect(await notifyCustomers(ids, log)).toBe(1);
    const kinds = (await prisma.orderMailLog.findMany({ orderBy: { id: 'asc' } })).map((m) => m.kind);
    expect(kinds).toEqual(['not_home', 'delivered']);
    await saveSettings({ ...getSettings(), notifyDelivered: false });
  });
});
