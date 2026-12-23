import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from './prisma.js';
import { importOrders, parseCsv, readImport } from './order-import.js';
import { bakeryReport } from './reports.js';
import { directoryAddress, log, openCampaign, resetDb } from '../../test/db.js';

beforeEach(resetDb);
afterEach(() => vi.unstubAllGlobals());

const HEAD = 'Name;Strasse;Hausnummer;PLZ;Ort;Grösse;Anzahl;Gruppe;Bemerkung\n';
const LIST = `${HEAD}Anna Müller;Musterweg;1;8000;Musterstadt;42;1;Nord;"klingeln; dann warten"
Beat Beispiel;Musterweg;2;8000;Musterstadt;38/39;2;Nord;
Carla Test;Fernweg;7;8001;Anderswo;42;;Süd;
Ohne Adresse;;;;;40;1;Süd;
`;

async function draft() {
  const { campaign } = await openCampaign();
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: 'DRAFT' } });
  for (const [name, lat] of [
    ['Weit weg', 47.9],
    ['Nah', 47.37],
  ] as const)
    await prisma.depot.create({
      data: { campaignId: campaign.id, name, street: 'Musterweg', houseNumber: '9', zip: '8000', city: 'Musterstadt', lat, lng: 8.54 },
    });
  await directoryAddress(1);
  await directoryAddress(2);
  return campaign;
}

describe('reading a list', () => {
  it('handles separators, quotes and line breaks in fields', () => {
    expect(parseCsv('a,b\r\n"x, ""y""","1\n2"\r\n')).toEqual([
      ['a', 'b'],
      ['x, "y"', '1\n2'],
    ]);
  });

  it('reads umlauts from UTF-8 (with and without BOM) and from Windows-1252', () => {
    for (const file of [Buffer.from(LIST), Buffer.from(`\uFEFF${LIST}`), Buffer.from(LIST, 'latin1')]) {
      const { rows, problems } = readImport(file);
      expect(rows.map((r) => [r.name, r.size, r.quantity, r.group])).toEqual([
        ['Anna Müller', '42', 1, 'Nord'],
        ['Beat Beispiel', '38/39', 2, 'Nord'],
        ['Carla Test', '42', null, 'Süd'],
      ]);
      expect(rows[0].notes).toBe('klingeln; dann warten');
      expect(problems).toEqual([{ line: 5, name: 'Ohne Adresse', reason: 'address' }]);
    }
  });

  it('names missing columns', () => {
    expect(() => readImport(Buffer.from('Name;Grösse\nAnna;42\n'))).toThrow('import_columns');
  });
});

describe('importing a list', () => {
  it('previews without storing, then stores orders, sizes and one route per group', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url);
      return new Response(JSON.stringify({ results: [{ attrs: { detail: 'fernweg 7 8001 anderswo', lat: 47.5, lon: 8.6 } }] }));
    });
    const campaign = await draft();
    const file = Buffer.from(LIST);

    const preview = await importOrders(campaign.id, file, 'Schuhe', false, log);
    expect(preview).toMatchObject({ orders: 3, pieces: 4, skipped: 0, applied: false });
    expect(await prisma.order.count()).toBe(0);
    expect(asked).toHaveLength(0);

    const done = await importOrders(campaign.id, file, 'Schuhe', true, log);
    expect(done).toMatchObject({ orders: 3, applied: true, withoutLocation: 0 });
    // Only the address that is not in the directory is looked up, without the name.
    expect(asked).toHaveLength(1);
    expect(asked[0]).not.toContain('Carla');

    const orders = await prisma.order.findMany({
      orderBy: { number: 'asc' },
      include: { items: true, route: { include: { depot: true } } },
    });
    expect(orders.map((o) => [o.number, o.status, o.route?.name, o.locationSource, o.totalRappen])).toEqual([
      [1, 'CONFIRMED', 'Nord', 'DIRECTORY', 0],
      [2, 'CONFIRMED', 'Nord', 'DIRECTORY', 0],
      [3, 'CONFIRMED', 'Süd', 'GEOCODED', 0],
    ]);
    expect(orders[0].route?.depot?.name).toBe('Nah');
    expect(orders.every((o) => o.routeSeq !== null)).toBe(true);
    expect(await prisma.productSize.count({ where: { product: { nameDe: 'Schuhe' } } })).toBe(2);

    // The same list again brings nothing twice.
    expect(await importOrders(campaign.id, file, 'Schuhe', true, log)).toMatchObject({ orders: 0, skipped: 3 });
    expect(await prisma.order.count()).toBe(3);
  });

  it('updates item and size from a corrected list, but keeps route and pin', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ results: [] })));
    const campaign = await draft();
    await importOrders(campaign.id, Buffer.from(LIST), 'Schuhe', true, log);
    const before = await prisma.order.findMany({ orderBy: { number: 'asc' } });
    const list = `Name;Strasse;Hausnummer;PLZ;Artikel;Ort;Grösse;Gruppe
Anna Müller;Musterweg;1;8000;Schuhe orange;Musterstadt;42;Süd
Beat Beispiel;Musterweg;2;8000;Schuhe violett;Musterstadt;38;Süd
Carla Test;Fernweg;7;8001;;Anderswo;;
Dora Neu;Musterweg;2;8000;Schuhe violett;Musterstadt;9;Nord
`;
    const preview = await importOrders(campaign.id, Buffer.from(list), 'Egal', false, log);
    expect(preview).toMatchObject({ orders: 1, updated: 2, skipped: 1, applied: false });
    expect(preview.products).toEqual([
      { name: 'Schuhe violett', orders: 2 },
      { name: 'Schuhe orange', orders: 1 },
    ]);
    await importOrders(campaign.id, Buffer.from(list), 'Egal', true, log);

    const orders = await prisma.order.findMany({ orderBy: { number: 'asc' }, include: { items: true } });
    expect(orders.map((o) => o.items.map((i) => [i.productName, i.sizeLabel, i.quantity]))).toEqual([
      [['Schuhe orange', '42', 1]],
      [['Schuhe violett', '38', 2]],
      [['Schuhe', '42', 1]],
      [['Schuhe violett', '9', 1]],
    ]);
    expect(orders.slice(0, 3).map((o) => [o.routeId, o.lat])).toEqual(before.map((o) => [o.routeId, o.lat]));
    // The packing list per route: by item, sizes in natural order.
    const report = await bakeryReport(campaign.id);
    expect(report?.routes.find((r) => r.name === 'Nord')?.lines.map((l) => [l.productName, l.sizeLabel, l.quantity])).toEqual([
      ['Schuhe orange', '42', 1],
      ['Schuhe violett', '9', 1],
      ['Schuhe violett', '38', 2],
    ]);
    expect(await importOrders(campaign.id, Buffer.from(list), 'Egal', true, log)).toMatchObject({ orders: 0, updated: 0, skipped: 4 });
  });

  it('only goes into drafts', async () => {
    const { campaign } = await openCampaign();
    await expect(importOrders(campaign.id, Buffer.from(LIST), 'Schuhe', true, log)).rejects.toThrow('import_draft_only');
  });
});
