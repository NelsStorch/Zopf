import Link from 'next/link';
import { formatDate, type AdminCampaignSummary, type MessageKey } from '@zopf/shared';
import { StatusBadge } from '@/components/admin/ui';
import { serverApi } from '@/lib/api';
import { getI18n } from '@/lib/i18n';

export default async function CampaignsPage() {
  const { locale, t } = await getI18n();
  const isEn = locale === 'en';
  const { data } = await serverApi<AdminCampaignSummary[]>('/api/v1/admin/campaigns');
  const campaigns = data ?? [];

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-950 sm:text-3xl">{t('campaigns.title')}</h1>
          <p className="mt-0.5 text-xs text-stone-500">
            {isEn
              ? 'Manage current, planned, and archived campaigns.'
              : 'Alle laufenden, geplanten und archivierten Zopfbackaktionen verwalten.'}
          </p>
        </div>
        <Link
          href="/admin/aktionen/neu"
          className="inline-flex min-h-[40px] w-fit items-center gap-2 rounded-xl bg-brand px-4 py-2 text-xs font-bold text-on-brand shadow-xs transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <span aria-hidden="true">+</span>
          <span>{t('campaigns.new')}</span>
        </Link>
      </div>

      {campaigns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
          <p className="text-sm text-stone-500">{t('campaigns.empty')}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {campaigns.map((c) => (
            <article
              key={c.id}
              className="group flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs transition-all hover:border-brand/40 hover:shadow-xs"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge status={c.status} label={t(`status.${c.status}` as MessageKey)} />
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-stone-700">
                    {t('campaigns.orders', { count: c.orderCount })}
                  </span>
                </div>

                <div>
                  <Link href={`/admin/aktionen/${c.id}`} className="block">
                    <h2 className="text-lg font-extrabold text-stone-950 transition-colors group-hover:text-brand">{c.name}</h2>
                  </Link>
                  <p className="mt-1 text-xs text-stone-500">
                    {t('campaigns.delivery', { date: formatDate(c.deliveryDate, locale, true) })}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3.5 text-xs">
                <div className="flex flex-wrap gap-3">
                  <Link href={`/admin/aktionen/${c.id}/bestellungen`} className="font-semibold text-stone-600 hover:text-brand">
                    {t('orders.title')}
                  </Link>
                  <Link href={`/admin/aktionen/${c.id}/routen`} className="font-semibold text-stone-600 hover:text-brand">
                    {t('planning.title')}
                  </Link>
                  <Link href={`/admin/aktionen/${c.id}/backstube`} className="font-semibold text-stone-600 hover:text-brand">
                    {t('bakery.title')}
                  </Link>
                </div>
                <Link href={`/admin/aktionen/${c.id}`} className="font-bold text-brand hover:underline">
                  {isEn ? 'Manage →' : 'Einrichten →'}
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
