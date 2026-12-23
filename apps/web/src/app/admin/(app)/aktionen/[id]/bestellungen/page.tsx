import { notFound } from 'next/navigation';
import { formatChf, type AdminCampaign, type AdminOrderRow, type CampaignComparison } from '@zopf/shared';
import { BankImport } from '@/components/admin/BankImport';
import { CampaignComparisonCard } from '@/components/admin/CampaignComparisonCard';
import { CampaignSubnav } from '@/components/admin/CampaignSubnav';
import { OrderImport } from '@/components/admin/OrderImport';
import { OrdersTable } from '@/components/admin/OrdersTable';
import { serverApi } from '@/lib/api';
import { getI18n } from '@/lib/i18n';

/** All orders of a campaign: search, tick off payments, send reminders, export CSV. */
export default async function OrdersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [{ data: campaign }, { data: orders }, { data: comparison }, { locale, t }] = await Promise.all([
    serverApi<AdminCampaign>(`/api/v1/admin/campaigns/${id}`),
    serverApi<AdminOrderRow[]>(`/api/v1/admin/campaigns/${id}/orders`),
    serverApi<CampaignComparison>(`/api/v1/admin/campaigns/${id}/comparison`),
    getI18n(),
  ]);
  if (!campaign || !orders) notFound();
  const chf = (r: number) => `CHF ${formatChf(r, locale)}`;

  const confirmed = orders.filter((o) => o.status === 'CONFIRMED');
  const pieces = confirmed.reduce((s, o) => s + o.pieces, 0);
  const totalRappen = confirmed.reduce((s, o) => s + o.totalRappen, 0);
  const donationRappen = confirmed.reduce((s, o) => s + o.donationRappen, 0);
  const openRappen = confirmed.filter((o) => o.paymentStatus === 'OPEN').reduce((s, o) => s + o.totalRappen, 0);

  return (
    <section className="space-y-6">
      <CampaignSubnav
        locale={locale}
        campaign={campaign}
        rightActions={
          <a
            href={`/api/v1/admin/campaigns/${campaign.id}/orders.csv`}
            className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-800 shadow-2xs transition-colors hover:bg-stone-50"
          >
            {t('orders.csv')}
          </a>
        }
      />

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500">{t('admin.overview.confirmed')}</span>
          <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-stone-950">{confirmed.length}</p>
        </div>
        <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500">{t('admin.overview.pieces')}</span>
          <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-brand">{pieces}</p>
        </div>
        <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500">{t('admin.overview.total')}</span>
          <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-emerald-700">{chf(totalRappen)}</p>
          <span className="text-[11px] font-semibold text-emerald-700">
            {t('admin.overview.donations')}: {chf(donationRappen)}
          </span>
        </div>
        <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500">{t('admin.overview.outstanding')}</span>
          <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-amber-700">{chf(openRappen)}</p>
        </div>
      </div>

      {comparison && <CampaignComparisonCard locale={locale} comparison={comparison} />}

      {confirmed.some((o) => o.paymentMethod === 'QR_INVOICE') && <BankImport locale={locale} campaignId={campaign.id} />}

      {campaign.status === 'DRAFT' && (
        <OrderImport locale={locale} campaignId={campaign.id} productName={campaign.products[0]?.nameDe ?? ''} />
      )}

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
          <p className="text-sm text-stone-500">{t('orders.empty')}</p>
        </div>
      ) : (
        <OrdersTable locale={locale} initial={orders} key={orders.length} />
      )}
    </section>
  );
}
