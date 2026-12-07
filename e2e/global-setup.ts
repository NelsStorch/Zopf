import bcrypt from 'bcryptjs';
import { E2E } from './env';
import { prisma } from './db';

/**
 * Empties the e2e database (settings and migrations stay) and puts in an open
 * campaign with one product, three directory addresses and an admin account.
 */
export default async function setup() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename NOT IN ('_prisma_migrations', 'app_settings')`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);

  await prisma.user.create({
    data: {
      username: E2E.admin.username,
      displayName: 'E2E',
      passwordHash: await bcrypt.hash(E2E.admin.password, 10),
      mustChangePassword: false,
    },
  });

  const deliveryDate = new Date();
  deliveryDate.setUTCHours(0, 0, 0, 0);
  deliveryDate.setUTCDate(deliveryDate.getUTCDate() + 14);
  await prisma.campaign.create({
    data: {
      slug: 'e2e-aktion',
      name: 'E2E-Aktion',
      status: 'OPEN',
      deliveryDate,
      deliveryTimeText: 'ab 8 Uhr',
      orderDeadline: new Date(Date.now() + 7 * 86_400_000),
      zipCodes: ['8000'],
      orderPrefix: 'E2E',
      products: {
        create: [
          {
            nameDe: 'Butterzopf',
            sizes: {
              create: [
                { labelDe: '500 g', priceRappen: 800, sortOrder: 0 },
                { labelDe: '1 kg', priceRappen: 1400, sortOrder: 1, maxQuantity: 1 },
              ],
            },
          },
        ],
      },
    },
  });
  for (let i = 1; i <= 3; i++) {
    await prisma.address.create({
      data: {
        egaid: BigInt(900_000 + i),
        street: 'Testgasse',
        houseNumber: String(i),
        zip: '8000',
        city: 'Musterstadt',
        lat: 47.37 + i / 1000,
        lng: 8.54,
        searchText: `testgasse ${i}`,
      },
    });
  }
  await prisma.$disconnect();
}
