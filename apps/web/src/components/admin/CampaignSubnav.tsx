'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { formatDate, translator, type CampaignStatus, type Locale, type MessageKey } from '@zopf/shared';
import { StatusBadge } from './ui';

interface CampaignSubnavProps {
  locale: Locale;
  campaign: {
    id: number;
    name: string;
    status?: CampaignStatus;
    deliveryDate?: string;
    deliveryTimeText?: string | null;
    orderCount?: number;
  };
  rightActions?: React.ReactNode;
}

/**
 * Persistent workflow header across all /admin/aktionen/[id]/* views so the
 * committee can switch between Setup, Orders, Routes, and Bakery in one click.
 */
export function CampaignSubnav({ locale, campaign, rightActions }: CampaignSubnavProps) {
  const pathname = usePathname();
  const t = translator(locale);
  const isEn = locale === 'en';
  const base = `/admin/aktionen/${campaign.id}`;

  const sections = [
    {
      href: base,
      label: isEn ? '1. Setup & Products' : '1. Einrichtung & Angebot',
      active: pathname === base,
    },
    {
      href: `${base}/bestellungen`,
      label:
        campaign.orderCount !== undefined
          ? `${isEn ? '2. Orders' : '2. Bestellungen'} (${campaign.orderCount})`
          : isEn
            ? '2. Orders & Payments'
            : '2. Bestellungen & Zahlungen',
      active: pathname.startsWith(`${base}/bestellungen`),
    },
    {
      href: `${base}/routen`,
      label: isEn ? '3. Route Planning' : '3. Tourenplanung',
      active: pathname.startsWith(`${base}/routen`),
    },
    {
      href: `${base}/backstube`,
      label: isEn ? '4. Bakery (Live)' : '4. Backstube (Live)',
      active: pathname.startsWith(`${base}/backstube`),
    },
  ];

  return (
    <div className="space-y-4 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/admin/aktionen"
              className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 transition-colors hover:text-brand"
            >
              <span aria-hidden="true">←</span>
              <span>{t('campaigns.back')}</span>
            </Link>
            {campaign.status && (
              <>
                <span className="text-stone-300">·</span>
                <StatusBadge status={campaign.status} label={t(`status.${campaign.status}` as MessageKey)} />
              </>
            )}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-950 sm:text-3xl">{campaign.name}</h1>
          {campaign.deliveryDate && (
            <p className="text-xs font-medium text-stone-500">
              {t('campaigns.delivery', { date: formatDate(campaign.deliveryDate, locale) })}
              {campaign.deliveryTimeText ? ` (${campaign.deliveryTimeText})` : ''}
            </p>
          )}
        </div>

        {rightActions && <div className="flex flex-wrap items-center gap-2">{rightActions}</div>}
      </div>

      {/* 4-Step Campaign Workflow Switcher */}
      <nav
        aria-label={isEn ? 'Campaign sections' : 'Aktionsbereiche'}
        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-stone-200/80 bg-stone-100/80 p-1"
      >
        {sections.map((sec) => (
          <Link
            key={sec.href}
            href={sec.href}
            aria-current={sec.active ? 'page' : undefined}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
              sec.active
                ? 'bg-white text-stone-950 shadow-2xs ring-1 ring-stone-200/70'
                : 'text-stone-600 hover:bg-white/60 hover:text-stone-950'
            }`}
          >
            {sec.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
