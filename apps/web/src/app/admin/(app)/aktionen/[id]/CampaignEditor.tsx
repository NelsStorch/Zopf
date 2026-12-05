'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { translator, type AdminCampaign, type CampaignStatus, type Locale, type MessageKey } from '@zopf/shared';
import { AddressDirectory } from '@/components/admin/AddressDirectory';
import { CampaignForm } from '@/components/admin/CampaignForm';
import { CampaignSubnav } from '@/components/admin/CampaignSubnav';
import { DepotsEditor } from '@/components/admin/DepotsEditor';
import { ProductsEditor } from '@/components/admin/ProductsEditor';
import { ReminderPanel } from '@/components/admin/ReminderPanel';
import { Button, Notice } from '@/components/admin/ui';
import { api, errorMessage } from '@/lib/client';

export type SetupTab = 'products' | 'settings' | 'addresses' | 'depots' | 'reminders';

/** Which status changes the page offers from which status. */
const NEXT: Record<CampaignStatus, { to: CampaignStatus; label: MessageKey; primary?: boolean }[]> = {
  DRAFT: [{ to: 'OPEN', label: 'campaign.open', primary: true }],
  OPEN: [{ to: 'CLOSED', label: 'campaign.close', primary: true }],
  CLOSED: [
    { to: 'OPEN', label: 'campaign.open' },
    { to: 'ARCHIVED', label: 'campaign.archive' },
  ],
  ARCHIVED: [{ to: 'CLOSED', label: 'campaign.close' }],
};

export function CampaignEditor({
  locale,
  initial,
  initialTab = 'products',
  postalAddress,
}: {
  locale: Locale;
  initial: AdminCampaign;
  initialTab?: SetupTab;
  postalAddress: boolean;
}) {
  const t = translator(locale);
  const isEn = locale === 'en';
  const router = useRouter();
  const [campaign, setCampaign] = useState(initial);
  const [currentTab, setCurrentTab] = useState<SetupTab>(initialTab);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function setStatus(status: CampaignStatus) {
    setBusy(true);
    setError(null);
    const result = await api<AdminCampaign>(`/api/v1/admin/campaigns/${campaign.id}/status`, 'PUT', { status });
    setBusy(false);
    if (result.ok && result.data) setCampaign(result.data);
    else setError(errorMessage(locale, result));
  }

  async function copy() {
    setBusy(true);
    const result = await api<AdminCampaign>(`/api/v1/admin/campaigns/${campaign.id}/copy`, 'POST');
    setBusy(false);
    if (result.ok && result.data) router.push(`/admin/aktionen/${result.data.id}`);
    else setError(errorMessage(locale, result));
  }

  async function remove() {
    if (!window.confirm(t('campaign.deleteConfirm'))) return;
    const result = await api(`/api/v1/admin/campaigns/${campaign.id}`, 'DELETE');
    if (result.ok) {
      router.push('/admin/aktionen');
      router.refresh();
    } else setError(errorMessage(locale, result));
  }

  const activeProducts = campaign.products.filter((p) => p.isActive && p.sizes.some((s) => s.isActive)).length;

  const tabs: { id: SetupTab; label: string; badge?: string; warn?: boolean }[] = [
    {
      id: 'products',
      label: t('products.title'),
      badge: String(activeProducts),
      warn: activeProducts === 0,
    },
    {
      id: 'settings',
      label: isEn ? 'Dates, Area & Texts' : 'Termine, PLZ & Texte',
    },
    {
      id: 'addresses',
      label: t('addresses.title'),
      badge: campaign.zipCodes.length > 0 ? `${campaign.zipCodes.length} PLZ` : '0 PLZ',
      warn: campaign.zipCodes.length === 0,
    },
    {
      id: 'depots',
      label: t('depots.title'),
      badge: String(campaign.depots.length),
      warn: campaign.depots.length === 0,
    },
    {
      id: 'reminders',
      label: isEn ? 'Reminder Mail' : 'Erinnerungs-Mail',
    },
  ];

  return (
    <div className="space-y-6">
      <CampaignSubnav
        locale={locale}
        campaign={campaign}
        rightActions={
          <>
            {NEXT[campaign.status].map(({ to, label, primary }) => (
              <Button key={to} variant={primary ? 'primary' : 'secondary'} disabled={busy} onClick={() => setStatus(to)}>
                {t(label)}
              </Button>
            ))}
            {campaign.status !== 'DRAFT' && campaign.orderCount === 0 && (
              <Button variant="ghost" disabled={busy} onClick={() => setStatus('DRAFT')}>
                {t('campaign.toDraft')}
              </Button>
            )}
            <Button disabled={busy} onClick={copy}>
              {t('campaign.copy')}
            </Button>
            {campaign.orderCount === 0 && (
              <Button variant="danger" disabled={busy} onClick={remove}>
                {t('campaign.delete')}
              </Button>
            )}
          </>
        }
      />

      {error && <Notice kind="error">{error}</Notice>}

      {/* Setup Sub-Tabs with Readiness Badges */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-stone-200/90 pb-3">
        {tabs.map((tab) => {
          const active = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCurrentTab(tab.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                active
                  ? 'bg-stone-900 text-white shadow-2xs'
                  : 'border border-stone-200/80 bg-white text-stone-700 hover:bg-stone-50 hover:text-stone-950'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                    active ? 'bg-white/20 text-white' : tab.warn ? 'bg-amber-100 text-amber-900' : 'bg-stone-100 text-stone-700'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Setup Pane */}
      <div>
        {currentTab === 'products' && <ProductsEditor locale={locale} campaign={campaign} onChange={setCampaign} />}
        {currentTab === 'settings' && <CampaignForm key={campaign.id} locale={locale} campaign={campaign} onSaved={setCampaign} />}
        {currentTab === 'addresses' && <AddressDirectory locale={locale} zipCodes={campaign.zipCodes} />}
        {currentTab === 'depots' && <DepotsEditor locale={locale} campaign={campaign} onChange={setCampaign} />}
        {currentTab === 'reminders' && (
          <ReminderPanel locale={locale} campaignId={campaign.id} open={campaign.status === 'OPEN'} postalAddress={postalAddress} />
        )}
      </div>
    </div>
  );
}
