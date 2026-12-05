import { notFound } from 'next/navigation';
import type { AdminCampaign } from '@zopf/shared';
import { serverApi } from '@/lib/api';
import { getDynamicBrand } from '@/lib/brand';
import { getI18n } from '@/lib/i18n';
import { CampaignEditor, type SetupTab } from './CampaignEditor';

const VALID_TABS = new Set<SetupTab>(['products', 'settings', 'addresses', 'depots', 'reminders']);

export default async function CampaignPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  if (!/^\d+$/.test(id)) notFound();
  const [{ data }, brand, { locale }] = await Promise.all([
    serverApi<AdminCampaign>(`/api/v1/admin/campaigns/${id}`),
    getDynamicBrand(),
    getI18n(),
  ]);
  if (!data) notFound();

  const initialTab: SetupTab = tab && VALID_TABS.has(tab as SetupTab) ? (tab as SetupTab) : 'products';

  return <CampaignEditor locale={locale} initial={data} initialTab={initialTab} postalAddress={brand.postalAddress !== null} />;
}
