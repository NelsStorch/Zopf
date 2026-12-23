import type { FastifyBaseLogger } from 'fastify';
import type { Prisma } from '@prisma/client';
import type { ImportProblem, OrderImportResult } from '@zopf/shared';
import { prisma } from './prisma.js';
import { geocodeAddress } from './geocode.js';
import { normalizeForSearch } from './geo.js';
import { optimizeRoute } from './planning.js';
import { haversine, ROUTE_COLORS } from './routing.js';

/**
 * Orders from a list (CSV) instead of the public form, e.g. things already paid
 * that only need to be brought round. No e-mail, no price; a "group" column
 * becomes one route per group.
 */

export class ImportError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export const MAX_IMPORT_ROWS = 1000;

const COLUMNS = {
  name: ['name'],
  firstName: ['vorname', 'first name'],
  lastName: ['nachname', 'last name'],
  street: ['strasse', 'street'],
  houseNumber: ['hausnummer', 'nr', 'nummer', 'house number'],
  zip: ['plz', 'postleitzahl', 'zip'],
  city: ['ort', 'wohnort', 'city'],
  product: ['artikel', 'produkt', 'product', 'item'],
  size: ['grosse', 'groesse', 'schuhgrosse', 'schuhgroesse', 'size'],
  quantity: ['anzahl', 'menge', 'quantity'],
  group: ['gruppe', 'abteilung', 'route', 'group'],
  phone: ['telefon', 'handy', 'mobile', 'phone'],
  notes: ['bemerkung', 'bemerkungen', 'kommentar', 'notes'],
} as const;
type Column = keyof typeof COLUMNS;

export interface ImportRow {
  line: number;
  name: string;
  street: string;
  houseNumber: string;
  zip: string;
  city: string;
  /** null = not in the list: new orders get the default, existing ones keep theirs. */
  product: string | null;
  size: string | null;
  quantity: number | null;
  group: string | null;
  phone: string | null;
  notes: string | null;
}

/** UTF-8, or Windows-1252 as Excel likes to save it (otherwise umlauts break). */
export function decodeText(file: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(file);
  } catch {
    return new TextDecoder('windows-1252').decode(file);
  }
}

/** Fields of a CSV text; quotes may hold separators and line breaks. */
export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0];
  const separator = [';', ',', '\t'].reduce((best, c) => (firstLine.split(c).length > firstLine.split(best).length ? c : best));
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') field += text[++i];
      else quoted = false;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === separator) {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      rows.push([...row, field]);
      row = [];
      field = '';
    } else if (c !== '\r') field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows.map((r) => r.map((f) => f.trim()));
}

export function readImport(file: Buffer): { rows: ImportRow[]; problems: ImportProblem[] } {
  const [header, ...lines] = parseCsv(decodeText(file).replace(/^\uFEFF/, ''));
  const titles = (header ?? []).map(normalizeForSearch);
  const index = {} as Record<Column, number>;
  for (const key of Object.keys(COLUMNS) as Column[]) index[key] = titles.findIndex((t) => (COLUMNS[key] as readonly string[]).includes(t));
  if ((index.name < 0 && index.lastName < 0) || index.street < 0 || index.zip < 0 || index.city < 0)
    throw new ImportError('import_columns');
  if (lines.length > MAX_IMPORT_ROWS) throw new ImportError('import_too_many');

  const rows: ImportRow[] = [];
  const problems: ImportProblem[] = [];
  for (const [i, cells] of lines.entries()) {
    if (cells.every((c) => !c)) continue;
    const get = (key: Column, max: number) => (index[key] < 0 ? '' : (cells[index[key]] ?? '')).slice(0, max);
    const line = i + 2;
    const name = get('name', 120) || `${get('firstName', 60)} ${get('lastName', 59)}`.trim();
    const quantity = get('quantity', 10) === '' ? null : Number(get('quantity', 10));
    const problem = (reason: ImportProblem['reason']) => problems.push({ line, name, reason });
    if (!name) problem('name');
    else if (!get('street', 120) || !/^\d{4}$/.test(get('zip', 10)) || !get('city', 80)) problem('address');
    else if (quantity !== null && (!Number.isInteger(quantity) || quantity < 1 || quantity > 99)) problem('quantity');
    else
      rows.push({
        line,
        name,
        street: get('street', 120),
        houseNumber: get('houseNumber', 20),
        zip: get('zip', 4),
        city: get('city', 80),
        product: get('product', 120) || null,
        size: get('size', 60) || null,
        quantity,
        group: get('group', 80) || null,
        phone: get('phone', 40) || null,
        notes: get('notes', 500) || null,
      });
  }
  return { rows, problems };
}

const addressKey = (a: { street: string; houseNumber: string; zip: string }) =>
  normalizeForSearch(`${a.street} ${a.houseNumber.replace(/\s+/g, '')} ${a.zip}`);
const orderKey = (o: { name: string } & Parameters<typeof addressKey>[0]) => `${normalizeForSearch(o.name)}|${addressKey(o)}`;

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return groups;
}

type Place = { addressId: number | null; lat: number | null; lng: number | null; source: 'DIRECTORY' | 'GEOCODED' | 'NONE' };

/** Position of each address: from the directory, otherwise geo.admin.ch (address only, four at a time). */
async function locate(rows: ImportRow[]): Promise<Map<string, Place>> {
  const places = new Map<string, Place>();
  const known = await prisma.address.findMany({ where: { zip: { in: [...new Set(rows.map((r) => r.zip))] } } });
  for (const a of known) places.set(addressKey(a), { addressId: a.id, lat: a.lat, lng: a.lng, source: 'DIRECTORY' });
  const missing = [...new Map(rows.map((r) => [addressKey(r), r])).entries()].filter(([key]) => !places.has(key));
  const worker = async () => {
    for (let next = missing.shift(); next; next = missing.shift()) {
      const point = await geocodeAddress(next[1]);
      places.set(next[0], { addressId: null, lat: point?.lat ?? null, lng: point?.lng ?? null, source: point ? 'GEOCODED' : 'NONE' });
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return places;
}

const sizeKey = (r: { product: string; size: string }) => JSON.stringify([r.product, r.size]);

/** Finds or makes the products and (free) sizes of the list; sizes end up in natural order (38, 38/39, 40). */
async function ensureSizes(
  tx: Prisma.TransactionClient,
  campaignId: number,
  wanted: { product: string; size: string }[]
): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  const products = await tx.product.findMany({ where: { campaignId }, include: { sizes: true } });
  let sortOrder = Math.max(-1, ...products.map((p) => p.sortOrder)) + 1;
  for (const [nameDe, rows] of [...groupBy(wanted, (r) => r.product)].sort(([a], [b]) => a.localeCompare(b, 'de'))) {
    const known = products.find((p) => p.nameDe === nameDe);
    const productId = known?.id ?? (await tx.product.create({ data: { campaignId, nameDe, sortOrder: sortOrder++ } })).id;
    const sizes = [...(known?.sizes ?? [])];
    const missing = [...new Set(rows.map((r) => r.size))].filter((size) => !sizes.some((s) => s.labelDe === size));
    for (const labelDe of missing) sizes.push(await tx.productSize.create({ data: { productId, labelDe, priceRappen: 0 } }));
    sizes.sort((a, b) => a.labelDe.localeCompare(b.labelDe, 'de', { numeric: true }));
    for (const [i, s] of sizes.entries()) {
      ids.set(sizeKey({ product: nameDe, size: s.labelDe }), s.id);
      if (missing.length && s.sortOrder !== i) await tx.productSize.update({ where: { id: s.id }, data: { sortOrder: i } });
    }
  }
  return ids;
}

/**
 * Reads the list and, with `apply`, stores it. Only for drafts: they never show
 * on the public page, so neither do the free sizes made here. A corrected list can
 * be imported again: orders that are in already (same name and address) get the
 * item, size and quantity of the list, but keep their route and pin.
 */
export async function importOrders(
  campaignId: number,
  file: Buffer,
  productName: string,
  apply: boolean,
  log: FastifyBaseLogger
): Promise<OrderImportResult> {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, include: { depots: true } });
  if (!campaign) throw new ImportError('not_found');
  if (campaign.status !== 'DRAFT') throw new ImportError('import_draft_only');
  const { rows, problems } = readImport(file);

  const existing = await prisma.order.findMany({ where: { campaignId, status: { not: 'CANCELLED' } }, include: { items: true } });
  const seen = groupBy(existing, (o) => orderKey({ ...o, name: o.customerName }));
  const listed = groupBy(rows, orderKey);
  const fresh = rows
    .filter((r) => !seen.has(orderKey(r)))
    .map((r) => ({ ...r, product: r.product ?? productName, size: r.size ?? '-', quantity: r.quantity ?? 1 }));
  // Only what an import made (free, one item), and only when it is clear which order is meant.
  const changed = [...listed].flatMap(([key, [row, ...more]]) => {
    const [order, ...others] = seen.get(key) ?? [];
    if (!order || others.length || more.length || order.email || order.totalRappen !== 0 || order.items.length !== 1) return [];
    const [item] = order.items;
    const next = { product: row.product ?? item.productName, size: row.size ?? item.sizeLabel, quantity: row.quantity ?? item.quantity };
    const same = next.product === item.productName && next.size === item.sizeLabel && next.quantity === item.quantity;
    return same ? [] : [{ itemId: item.id, ...next }];
  });
  const count = (values: string[]) =>
    [...values.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<string, number>())].map(([name, orders]) => ({ name, orders }));
  const result: OrderImportResult = {
    orders: fresh.length,
    pieces: fresh.reduce((s, r) => s + r.quantity, 0),
    updated: changed.length,
    skipped: rows.length - fresh.length - changed.length,
    products: count([...fresh, ...changed].map((r) => r.product)),
    groups: count(fresh.flatMap((r) => (r.group ? [r.group] : []))),
    problems,
    applied: false,
    withoutLocation: 0,
  };
  if (!apply || fresh.length + changed.length === 0) return result;

  const places = await locate(fresh);
  const routeIds = await prisma.$transaction(
    async (tx) => {
      // Locks the campaign, so a double click does not import twice.
      await tx.$queryRaw`SELECT id FROM campaigns WHERE id = ${campaignId} FOR UPDATE`;
      const present = await tx.order.count({ where: { campaignId, status: { not: 'CANCELLED' } } });
      if (present !== existing.length) throw new ImportError('import_changed');

      const sizeIds = await ensureSizes(tx, campaignId, [...fresh, ...changed]);
      for (const c of changed)
        await tx.orderItem.update({
          where: { id: c.itemId },
          data: {
            productSizeId: sizeIds.get(sizeKey(c))!,
            productName: c.product,
            sizeLabel: c.size,
            quantity: c.quantity,
          },
        });

      const routes = new Map((await tx.route.findMany({ where: { campaignId } })).map((r) => [r.name, r.id]));
      const located = campaign.depots.filter((d) => d.lat !== null && d.lng !== null) as { id: number; lat: number; lng: number }[];
      const touched = new Set<number>();
      for (const { name } of result.groups) {
        let id = routes.get(name);
        if (id === undefined) {
          const points = fresh.filter((r) => r.group === name).map((r) => places.get(addressKey(r))!);
          const distance = (d: { lat: number; lng: number }) =>
            points.reduce((s, p) => s + (p.lat !== null && p.lng !== null ? haversine(d, { lat: p.lat, lng: p.lng }) : 0), 0);
          const depot = [...located].sort((a, b) => distance(a) - distance(b))[0];
          const n = routes.size;
          id = (
            await tx.route.create({
              data: { campaignId, name, color: ROUTE_COLORS[n % ROUTE_COLORS.length], depotId: depot?.id ?? null, sortOrder: n },
            })
          ).id;
          routes.set(name, id);
        }
        touched.add(id);
      }

      const { nextOrderNumber } = await tx.campaign.update({
        where: { id: campaignId },
        data: { nextOrderNumber: { increment: fresh.length } },
      });
      const now = new Date();
      for (const [i, r] of fresh.entries()) {
        const place = places.get(addressKey(r))!;
        await tx.order.create({
          data: {
            campaignId,
            number: nextOrderNumber - fresh.length + i,
            status: 'CONFIRMED',
            confirmedAt: now,
            customerName: r.name,
            // Unknown; every mail to an order checks for it.
            email: '',
            phone: r.phone,
            notes: r.notes,
            street: r.street,
            houseNumber: r.houseNumber,
            zip: r.zip,
            city: r.city,
            addressId: place.addressId,
            addressManual: place.source !== 'DIRECTORY',
            lat: place.lat,
            lng: place.lng,
            locationSource: place.source,
            paymentMethod: 'ON_DELIVERY',
            totalRappen: 0,
            routeId: r.group ? routes.get(r.group)! : null,
            items: {
              create: [
                {
                  productSizeId: sizeIds.get(sizeKey(r))!,
                  productName: r.product,
                  sizeLabel: r.size,
                  quantity: r.quantity,
                  unitPriceRappen: 0,
                },
              ],
            },
          },
        });
      }
      return [...touched];
    },
    { timeout: 60_000 }
  );
  for (const id of routeIds) await optimizeRoute(id);
  log.info({ campaignId, orders: fresh.length, updated: changed.length }, 'Liste importiert');
  return { ...result, applied: true, withoutLocation: fresh.filter((r) => places.get(addressKey(r))!.lat === null).length };
}
