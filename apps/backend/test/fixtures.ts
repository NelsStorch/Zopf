import { prisma } from '../src/lib/prisma.js';
import { openCampaign } from './db.js';

/** A confirmed order on a route, written straight to the database. */
export async function confirmedOrders(count: number, opts: { paymentMethod?: 'QR_INVOICE' | 'ON_DELIVERY' } = {}) {
  const { campaign, small } = await openCampaign();
  const route = await prisma.route.create({ data: { campaignId: campaign.id, name: 'Route 1', color: '#003d8f' } });
  const orders = [];
  for (let i = 1; i <= count; i++) {
    orders.push(
      await prisma.order.create({
        data: {
          campaignId: campaign.id,
          number: i,
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          customerName: `Kunde ${i}`,
          email: `kunde${i}@example.ch`,
          street: 'Musterweg',
          houseNumber: String(i),
          zip: '8000',
          city: 'Musterstadt',
          paymentMethod: opts.paymentMethod ?? 'ON_DELIVERY',
          totalRappen: 1600,
          routeId: route.id,
          routeSeq: i,
          items: { create: [{ productSizeId: small.id, productName: 'Zopf', sizeLabel: '500 g', quantity: 2, unitPriceRappen: 800 }] },
        },
      })
    );
  }
  await prisma.campaign.update({ where: { id: campaign.id }, data: { nextOrderNumber: count + 1 } });
  return { campaign, route, orders };
}
