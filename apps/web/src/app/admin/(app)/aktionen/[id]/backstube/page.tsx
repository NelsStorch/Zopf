import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AdminCampaign, BakeryReport } from '@zopf/shared';
import { AutoRefresh } from '@/components/admin/AutoRefresh';
import { CampaignSubnav } from '@/components/admin/CampaignSubnav';
import { serverApi } from '@/lib/api';
import { getI18n } from '@/lib/i18n';

/** Live bakery production & crate-packing display, optimized for high legibility on a kitchen screen. */
export default async function BakeryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [{ data: report }, { data: campaign }, { locale, t }] = await Promise.all([
    serverApi<BakeryReport>(`/api/v1/admin/campaigns/${id}/bakery`),
    serverApi<AdminCampaign>(`/api/v1/admin/campaigns/${id}`),
    getI18n(),
  ]);
  if (!report) notFound();
  const isEn = locale === 'en';

  return (
    <section className="space-y-6">
      <CampaignSubnav
        locale={locale}
        campaign={
          campaign ?? {
            id: report.campaign.id,
            name: report.campaign.name,
            deliveryDate: report.campaign.deliveryDate,
            orderCount: report.orders,
          }
        }
        rightActions={
          <>
            <AutoRefresh label={t('bakery.refresh')} seconds={30} />
            <a
              href={`/api/v1/admin/campaigns/${report.campaign.id}/bakery.pdf`}
              target="_blank"
              rel="noopener"
              className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-brand px-4 py-2 text-xs font-bold text-on-brand shadow-xs transition-all hover:brightness-110"
            >
              {t('bakery.pdf')}
            </a>
          </>
        }
      />

      {report.orders === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
          <p className="text-sm text-stone-500">{t('bakery.empty')}</p>
        </div>
      ) : (
        <>
          {/* 1. Total Production Counter Cards */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-extrabold text-stone-950">{t('bakery.totals')}</h2>
              <span className="text-xs font-semibold tabular-nums text-stone-500">
                {t('bakery.orders', { count: report.orders })} · {t('bakery.pieces', { count: report.pieces })}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {report.totals.map((line) => (
                <div
                  key={`${line.sizeId}-${line.productName}-${line.sizeLabel}`}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200/95 bg-white p-5 shadow-2xs"
                >
                  <div>
                    <span className="block text-sm font-bold text-stone-900">{line.productName}</span>
                    <span className="block text-xs font-medium text-stone-500">{line.sizeLabel}</span>
                  </div>
                  <p className="mt-4 text-5xl font-extrabold tracking-tight tabular-nums text-brand">{line.quantity}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Per-Route Crate Packing Lists */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-extrabold text-stone-950">{t('bakery.byRoute')}</h2>
              {report.routes.some((r) => r.id === null) && (
                <Link href={`/admin/aktionen/${report.campaign.id}/routen`} className="text-xs font-bold text-brand hover:underline">
                  {isEn ? 'Assign open stops in route planning →' : 'Offene Stopps in der Tourenplanung zuteilen →'}
                </Link>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {report.routes.map((route) => (
                <div
                  key={route.id ?? 'none'}
                  className={`rounded-2xl border p-5 shadow-2xs ${
                    route.id === null ? 'border-amber-200 bg-amber-50/50' : 'border-stone-200/95 bg-white'
                  }`}
                  style={route.color ? { borderLeft: `6px solid ${route.color}` } : undefined}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-stone-200/70 pb-3">
                    <span className="text-base font-extrabold text-stone-950">{route.name ?? t('bakery.noRoute')}</span>
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-bold tabular-nums text-stone-700">
                      {t('bakery.orders', { count: route.orders })} · {t('bakery.pieces', { count: route.pieces })}
                    </span>
                  </div>

                  <ul className="mt-3 divide-y divide-stone-100 text-sm">
                    {route.lines.map((line) => (
                      <li
                        key={`${line.sizeId}-${line.productName}-${line.sizeLabel}`}
                        className="flex items-center justify-between gap-3 py-2"
                      >
                        <span className="font-medium text-stone-800">
                          {line.productName} <span className="text-stone-500">· {line.sizeLabel}</span>
                        </span>
                        <span className="text-base font-extrabold tabular-nums text-stone-950">{line.quantity} ×</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
