import { notFound } from 'next/navigation';
import type { AdminCampaign, Planning } from '@zopf/shared';
import { CampaignSubnav } from '@/components/admin/CampaignSubnav';
import { PlanningBoard } from '@/components/admin/PlanningBoard';
import { serverApi } from '@/lib/api';
import { getI18n } from '@/lib/i18n';

export default async function RoutesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [{ data: planning }, { data: campaign }, { locale }] = await Promise.all([
    serverApi<Planning>(`/api/v1/admin/campaigns/${id}/planning`),
    serverApi<AdminCampaign>(`/api/v1/admin/campaigns/${id}`),
    getI18n(),
  ]);
  if (!planning) notFound();

  return (
    <section className="space-y-6">
      <CampaignSubnav
        locale={locale}
        campaign={
          campaign ?? {
            id: planning.campaign.id,
            name: planning.campaign.name,
          }
        }
      />
      <PlanningBoard locale={locale} initial={planning} />
    </section>
  );
}
