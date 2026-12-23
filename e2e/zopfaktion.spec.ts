import { expect, test } from '@playwright/test';
import { hashToken, newToken, prisma, releaseRouteToken } from './db';
import { E2E } from './env';

/**
 * The whole flow once, as people use it: order on the public page, confirm by
 * link, book the payment from a bank file in the admin, deliver with the route
 * link. Runs in order; each step builds on the one before.
 */
test.describe.configure({ mode: 'serial' });

test.afterAll(async () => {
  await prisma.$disconnect();
});

test('order: pick, address from the directory, contact, QR invoice', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Butterzopf').first()).toBeVisible();

  await page.goto('/bestellen');
  await page.getByRole('button', { name: 'Mehr: Butterzopf 500 g' }).click();
  await page.getByRole('button', { name: 'Mehr: Butterzopf 500 g' }).click();
  // Only one piece of 1 kg is left: the second click is blocked.
  const more1kg = page.getByRole('button', { name: 'Mehr: Butterzopf 1 kg' });
  await more1kg.click();
  await expect(more1kg).toBeDisabled();
  await expect(page.getByText('Nur noch 1 verfügbar').first()).toBeVisible();
  await page.getByRole('button', { name: 'Weniger: Butterzopf 1 kg' }).click();

  await page.getByRole('button', { name: 'Nur Zöpfe bestellen' }).click();

  await page.getByRole('combobox').fill('Testgasse 2');
  await page.getByRole('option', { name: /Testgasse 2/ }).click();

  await page.locator('#field-customerName').fill('Erika Muster');
  await page.locator('#field-email').fill('erika@example.ch');
  await page.getByRole('checkbox', { name: /mindestens 16 Jahre/ }).check();
  await page.locator('form button[type="submit"]:visible').first().click();

  await expect(page.getByText('Fast geschafft!')).toBeVisible();
  const order = await prisma.order.findFirstOrThrow({ where: { email: 'erika@example.ch' } });
  expect(order.status).toBe('PENDING_CONFIRMATION');
  expect(order.totalRappen).toBe(1600);
  expect(order.paymentMethod).toBe('QR_INVOICE');
});

test('confirm: the link from the mail gives the order its number', async ({ page }) => {
  const order = await prisma.order.findFirstOrThrow({ where: { email: 'erika@example.ch' } });
  // The real link is only in the mail: give the order one we know.
  const link = newToken();
  await prisma.order.update({ where: { id: order.id }, data: { confirmTokenHash: link.hash } });

  await page.goto(`/bestellung/bestaetigen/${link.token}`);
  const button = page.getByRole('button', { name: /bestätigen/i });
  if (await button.isVisible().catch(() => false)) await button.click();
  await expect(page.getByText('E2E-0001').first()).toBeVisible();
  expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('CONFIRMED');
});

test('admin: bank file books the payment', async ({ page }) => {
  await page.goto('/admin/login');
  await page.locator('input[name="username"]').fill(E2E.admin.username);
  await page.locator('input[name="password"]').fill(E2E.admin.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/admin(?!\/login)/);

  const campaign = await prisma.campaign.findUniqueOrThrow({ where: { slug: 'e2e-aktion' } });
  await page.goto(`/admin/aktionen/${campaign.id}/bestellungen`);
  await expect(page.getByText('Erika Muster').first()).toBeVisible();
  await expect(page.getByText('Eingang nach Zahlungsart')).toBeVisible();

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.054.001.08"><BkToCstmrDbtCdtNtfctn><GrpHdr><MsgId>e2e</MsgId></GrpHdr>
<Ntfctn><Id>n1</Id><Ntry><Amt Ccy="CHF">16.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><BookgDt><Dt>2026-11-30</Dt></BookgDt>
<NtryDtls><TxDtls><Refs><AcctSvcrRef>E2E-TX-1</AcctSvcrRef></Refs><Amt Ccy="CHF">16.00</Amt><CdtDbtInd>CRDT</CdtDbtInd>
<RltdPties><Dbtr><Pty><Nm>Erika Muster</Nm></Pty></Dbtr></RltdPties>
<RmtInf><Ustrd>Zopfaktion E2E-0001</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry></Ntfctn></BkToCstmrDbtCdtNtfctn></Document>`;
  await page.locator('input[type="file"]').setInputFiles({ name: 'camt054.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) });
  await expect(page.getByText('passt', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '1 Zahlungen verbuchen' }).click();
  await expect(page.getByText('1 Bestellungen als bezahlt (Bank) markiert.')).toBeVisible();

  const order = await prisma.order.findFirstOrThrow({ where: { email: 'erika@example.ch' } });
  expect(order).toMatchObject({ paymentStatus: 'PAID', paidVia: 'BANK' });
});

test('delivery: the route link shows the stop, "nobody home" mails the customer once', async ({ page }) => {
  const order = await prisma.order.findFirstOrThrow({ where: { email: 'erika@example.ch' } });
  const releasedAt = new Date();
  const route = await prisma.route.create({ data: { campaignId: order.campaignId, name: 'Route Nord', color: '#003d8f' } });
  const token = releaseRouteToken(route.id, releasedAt);
  await prisma.route.update({ where: { id: route.id }, data: { releasedAt, accessTokenHash: hashToken(token) } });
  await prisma.order.update({ where: { id: order.id }, data: { routeId: route.id, routeSeq: 1 } });

  // The page asks for fresh data once its scripts run; a click before that would go nowhere.
  const ready = page.waitForResponse((r) => r.url().includes(`/api/v1/public/routes/${token}`));
  await page.goto(`/route/${token}`);
  await ready;
  await expect(page.getByText('Erika Muster').first()).toBeVisible();
  await page.getByRole('button', { name: 'Niemand da' }).click();

  await expect
    .poll(async () => (await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).deliveryStatus, { timeout: 30_000 })
    .toBe('NOT_HOME');
  await expect
    .poll(async () => prisma.orderMailLog.count({ where: { orderId: order.id, kind: 'not_home' } }), { timeout: 20_000 })
    .toBe(1);
});

test('planning: a route goes on foot by default and can be switched to the car', async ({ page }) => {
  const campaign = await prisma.campaign.findUniqueOrThrow({ where: { slug: 'e2e-aktion' } });
  const route = await prisma.route.findFirstOrThrow({ where: { name: 'Route Nord' } });
  expect(route.travelMode).toBe('FOOT');
  // Ticked off in the test before; only open stops are listed at first.
  await prisma.order.updateMany({ where: { routeId: route.id }, data: { deliveryStatus: 'PENDING' } });
  const token = releaseRouteToken(route.id, route.releasedAt!);
  await page.goto(`/route/${token}`);
  await expect(page.getByRole('link', { name: 'Navigation' }).first()).toHaveAttribute('href', /travelmode=walking/);

  await page.goto('/admin/login');
  await page.locator('input[name="username"]').fill(E2E.admin.username);
  await page.locator('input[name="password"]').fill(E2E.admin.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/admin(?!\/login)/);
  await page.goto(`/admin/aktionen/${campaign.id}/routen`);
  await expect(page.getByText('· Zu Fuss')).toBeVisible();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByLabel(/Unterwegs/).selectOption('CAR');
  await page.screenshot({ path: 'test-results/route-travel-mode.png', fullPage: true });
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('· Mit dem Auto')).toBeVisible();
  expect((await prisma.route.findUniqueOrThrow({ where: { id: route.id } })).travelMode).toBe('CAR');

  await page.goto(`/route/${token}`);
  await expect(page.getByRole('link', { name: 'Navigation' }).first()).toHaveAttribute('href', /travelmode=driving/);
});

test('import: a list goes into a draft, one route per group', async ({ page }) => {
  const campaign = await prisma.campaign.create({
    data: {
      slug: 'e2e-liste',
      name: 'E2E-Liste',
      status: 'DRAFT',
      deliveryDate: new Date(Date.now() + 3 * 86_400_000),
      orderDeadline: new Date(),
      zipCodes: [],
      orderPrefix: 'E2EL',
    },
  });
  await page.goto('/admin/login');
  await page.locator('input[name="username"]').fill(E2E.admin.username);
  await page.locator('input[name="password"]').fill(E2E.admin.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/admin(?!\/login)/);
  await page.goto(`/admin/aktionen/${campaign.id}/bestellungen`);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Artikel').fill('Schuhe');
  const csv = 'Name;Strasse;Hausnummer;PLZ;Ort;Grösse;Gruppe\nJürg Muster;Testgasse;2;8000;Musterstadt;42;Nord\nOhne Adresse;;;;;40;Nord\n';
  // As Excel saves it: Windows-1252.
  await page.locator('input[type="file"]').setInputFiles({ name: 'liste.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'latin1') });
  await expect(page.getByText('1 Bestellungen mit 1 Stück')).toBeVisible();
  await expect(page.getByText('Adresse unvollständig')).toBeVisible();
  await page.screenshot({ path: 'test-results/import-preview.png' });
  await page.getByRole('button', { name: '1 Bestellungen übernehmen' }).click();
  await expect(page.getByText('Jürg Muster').first()).toBeVisible();
  const order = await prisma.order.findFirstOrThrow({ where: { campaignId: campaign.id }, include: { route: true } });
  expect(order).toMatchObject({ customerName: 'Jürg Muster', locationSource: 'DIRECTORY', route: { name: 'Nord' } });
  await page.goto('/');
  await expect(page.getByText('E2E-Liste')).toHaveCount(0);
});
