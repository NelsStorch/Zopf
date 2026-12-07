import { FastifyBaseLogger } from 'fastify';
import { DEFAULT_BRAND, normalizeHex, type Brand, type OrganizationSettings } from '@zopf/shared';
import { prisma } from './prisma.js';

let cachedSettings: OrganizationSettings | null = null;

function getFallbackSettings(): OrganizationSettings {
  const p = process.env.BRAND_COLOR_PRIMARY?.trim();
  const s = process.env.BRAND_COLOR_SECONDARY?.trim();
  return {
    orgName: process.env.ORG_NAME?.trim() || DEFAULT_BRAND.orgName,
    appName: process.env.APP_NAME?.trim() || DEFAULT_BRAND.appName,
    causeTitle: process.env.ORG_CAUSE_TITLE?.trim() || 'Bau Cevi-Huus',
    causeText:
      process.env.ORG_CAUSE?.trim() ||
      process.env.CAMPAIGN_PURPOSE?.trim() ||
      'Der gesamte Erlös fliesst direkt in den Bau unseres ersten eigenen Cevi-Huus.',
    causeUrl: process.env.ORG_CAUSE_URL?.trim() || 'https://www.cevihaus.ch/',
    contactEmail: process.env.CONTACT_EMAIL?.trim() || null,
    postalAddress: process.env.LEGAL_POSTAL_ADDRESS?.trim() || null,
    imprintUrl: process.env.LEGAL_IMPRINT_URL?.trim() || null,
    primaryColor: normalizeHex(p) || DEFAULT_BRAND.primary,
    secondaryColor: normalizeHex(s) || DEFAULT_BRAND.secondary,
    orderConfirmHours: Number(process.env.ORDER_CONFIRM_HOURS) || 48,
    notifyNotHome: true,
    notifyDelivered: false,
  };
}

const flag = (value: string | undefined, fallback: boolean) => (value === 'true' ? true : value === 'false' ? false : fallback);

export function getSettings(): OrganizationSettings {
  if (cachedSettings) return cachedSettings;
  return getFallbackSettings();
}

export function getBrandConfig(): Brand {
  const s = getSettings();
  return {
    orgName: s.orgName,
    appName: s.appName,
    primary: s.primaryColor || DEFAULT_BRAND.primary,
    secondary: s.secondaryColor || DEFAULT_BRAND.secondary,
    contactEmail: s.contactEmail || null,
    imprintUrl: s.imprintUrl || null,
    postalAddress: s.postalAddress || null,
    causeTitle: s.causeTitle || null,
    causeText: s.causeText || null,
    causeUrl: s.causeUrl || null,
  };
}

export async function initSettings(log: FastifyBaseLogger): Promise<void> {
  try {
    // The table comes from the Prisma migrations (db-migrate.sh runs before the server).
    const rows: { key: string; value: string }[] = await prisma.$queryRawUnsafe(`SELECT key, value FROM app_settings`);

    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(r.key, r.value);
    }

    const fallback = getFallbackSettings();

    if (map.size === 0) {
      // Seed initial settings from environment
      const entries: [string, string][] = [
        ['orgName', fallback.orgName],
        ['appName', fallback.appName],
        ['causeTitle', fallback.causeTitle || ''],
        ['causeText', fallback.causeText || ''],
        ['causeUrl', fallback.causeUrl || ''],
        ['contactEmail', fallback.contactEmail || ''],
        ['postalAddress', fallback.postalAddress || ''],
        ['imprintUrl', fallback.imprintUrl || ''],
        ['primaryColor', fallback.primaryColor || ''],
        ['secondaryColor', fallback.secondaryColor || ''],
        ['orderConfirmHours', String(fallback.orderConfirmHours)],
        ['notifyNotHome', String(fallback.notifyNotHome)],
        ['notifyDelivered', String(fallback.notifyDelivered)],
      ];

      for (const [k, v] of entries) {
        await prisma.$executeRawUnsafe(
          `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = now()`,
          k,
          v
        );
      }
      cachedSettings = fallback;
      log.info({ orgName: fallback.orgName }, 'seeded default app settings into database');
    } else {
      let causeTitle = map.get('causeTitle')?.trim() || fallback.causeTitle;
      let causeText = map.get('causeText')?.trim() || fallback.causeText;

      // Migrate legacy wording ("Neubau" -> "Bau", initial house construction)
      if (causeTitle && /neubau/i.test(causeTitle)) {
        causeTitle = causeTitle.replace(/neubau/gi, 'Bau');
        await prisma.$executeRawUnsafe(
          `INSERT INTO app_settings (key, value, updated_at) VALUES ('causeTitle', $1, now()) ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now()`,
          causeTitle
        );
      }
      if (causeText && /neubau/i.test(causeText)) {
        causeText = causeText.replace(/neubau/gi, 'Bau');
        await prisma.$executeRawUnsafe(
          `INSERT INTO app_settings (key, value, updated_at) VALUES ('causeText', $1, now()) ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now()`,
          causeText
        );
      }

      cachedSettings = {
        orgName: map.get('orgName')?.trim() || fallback.orgName,
        appName: map.get('appName')?.trim() || fallback.appName,
        causeTitle,
        causeText,
        causeUrl: map.get('causeUrl')?.trim() || fallback.causeUrl,
        contactEmail: map.get('contactEmail')?.trim() || null,
        postalAddress: map.get('postalAddress')?.trim() || null,
        imprintUrl: map.get('imprintUrl')?.trim() || null,
        primaryColor: normalizeHex(map.get('primaryColor')) || fallback.primaryColor,
        secondaryColor: normalizeHex(map.get('secondaryColor')) || fallback.secondaryColor,
        orderConfirmHours: Number(map.get('orderConfirmHours')) || fallback.orderConfirmHours,
        notifyNotHome: flag(map.get('notifyNotHome'), fallback.notifyNotHome),
        notifyDelivered: flag(map.get('notifyDelivered'), fallback.notifyDelivered),
      };
      log.info({ orgName: cachedSettings.orgName, appName: cachedSettings.appName }, 'loaded app settings from database');
    }
  } catch (err) {
    log.error({ err }, 'failed to load app settings from database, using env fallback');
    cachedSettings = getFallbackSettings();
  }
}

export async function saveSettings(input: OrganizationSettings): Promise<OrganizationSettings> {
  const entries: [string, string][] = [
    ['orgName', input.orgName.trim()],
    ['appName', input.appName.trim()],
    ['causeTitle', input.causeTitle?.trim() || ''],
    ['causeText', input.causeText?.trim() || ''],
    ['causeUrl', input.causeUrl?.trim() || ''],
    ['contactEmail', input.contactEmail?.trim() || ''],
    ['postalAddress', input.postalAddress?.trim() || ''],
    ['imprintUrl', input.imprintUrl?.trim() || ''],
    ['primaryColor', normalizeHex(input.primaryColor) || ''],
    ['secondaryColor', normalizeHex(input.secondaryColor) || ''],
    ['orderConfirmHours', String(input.orderConfirmHours)],
    ['notifyNotHome', String(input.notifyNotHome)],
    ['notifyDelivered', String(input.notifyDelivered)],
  ];

  for (const [k, v] of entries) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = now()`,
      k,
      v
    );
  }

  cachedSettings = {
    orgName: input.orgName.trim(),
    appName: input.appName.trim(),
    causeTitle: input.causeTitle?.trim() || null,
    causeText: input.causeText?.trim() || null,
    causeUrl: input.causeUrl?.trim() || null,
    contactEmail: input.contactEmail?.trim() || null,
    postalAddress: input.postalAddress?.trim() || null,
    imprintUrl: input.imprintUrl?.trim() || null,
    primaryColor: normalizeHex(input.primaryColor) || DEFAULT_BRAND.primary,
    secondaryColor: normalizeHex(input.secondaryColor) || DEFAULT_BRAND.secondary,
    orderConfirmHours: input.orderConfirmHours,
    notifyNotHome: input.notifyNotHome,
    notifyDelivered: input.notifyDelivered,
  };

  return cachedSettings;
}

export function getEnvPaymentInfo() {
  const iban = process.env.PAYMENT_IBAN?.replace(/\s+/g, '');
  const name = process.env.PAYMENT_CREDITOR_NAME?.trim();
  const address = process.env.PAYMENT_CREDITOR_ADDRESS?.trim();
  const zip = process.env.PAYMENT_CREDITOR_ZIP?.trim();
  const city = process.env.PAYMENT_CREDITOR_CITY?.trim();
  const twint = process.env.TWINT_QR_PAYLOAD?.trim();

  return {
    isIbanConfigured: Boolean(iban && name && zip && city),
    ibanMasked: iban ? `${iban.slice(0, 4)} •••• •••• ${iban.slice(-4)}` : null,
    creditorName: name || null,
    creditorAddress: address || null,
    creditorZipCity: zip && city ? `${zip} ${city}` : null,
    twintConfigured: Boolean(twint),
    notice:
      'Zahlungs- und Kontodaten (IBAN, TWINT) bleiben fest in der Server-Umgebung (.env) hinterlegt und können nicht über das Webinterface manipuliert werden.',
  };
}
