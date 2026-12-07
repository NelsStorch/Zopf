import fastify from 'fastify';
import { prisma } from '../src/lib/prisma.js';

/** Empties every table (not the migration history) and restarts the ids. */
export async function resetDb() {
  if (!/test/i.test(process.env.DATABASE_URL ?? '')) throw new Error('Tests leeren nur eine Testdatenbank (Name mit "test").');
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
}

export const log = fastify({ logger: false }).log;

/** An open campaign with one product in two sizes (CHF 8 and CHF 12). */
export async function openCampaign(opts: { maxQuantity?: number | null; deadlineInDays?: number } = {}) {
  const deliveryDate = new Date();
  deliveryDate.setUTCDate(deliveryDate.getUTCDate() + 10);
  const campaign = await prisma.campaign.create({
    data: {
      slug: `aktion-${Date.now()}-${Math.round(Math.random() * 1e6)}`,
      name: 'Testaktion',
      status: 'OPEN',
      deliveryDate,
      orderDeadline: new Date(Date.now() + (opts.deadlineInDays ?? 5) * 86_400_000),
      zipCodes: ['8000'],
      orderPrefix: 'ZOPF-T',
      products: {
        create: [
          {
            nameDe: 'Zopf',
            sizes: {
              create: [
                { labelDe: '500 g', priceRappen: 800, sortOrder: 0, maxQuantity: opts.maxQuantity ?? null },
                { labelDe: '1 kg', priceRappen: 1200, sortOrder: 1 },
              ],
            },
          },
        ],
      },
    },
    include: { products: { include: { sizes: { orderBy: { sortOrder: 'asc' } } } } },
  });
  const [small, large] = campaign.products[0].sizes;
  return { campaign, small, large };
}


/** An address from the directory inside the delivery area (no geocoding needed). */
export async function directoryAddress(n = 1) {
  const address = await prisma.address.create({
    data: {
      egaid: BigInt(1_000_000 + n),
      street: 'Musterweg',
      houseNumber: String(n),
      zip: '8000',
      city: 'Musterstadt',
      lat: 47.37 + n / 10_000,
      lng: 8.54,
      searchText: `musterweg ${n}`,
    },
  });
  return { kind: 'directory' as const, addressId: address.id };
}
