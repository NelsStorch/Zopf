import Link from 'next/link';
import { formatChf, formatDate, type AdminAuditLogRow, type AdminCampaignSummary, type BakeryReport } from '@zopf/shared';
import { DoubleBezelCard, StatusBadge } from '@/components/admin/ui';
import { serverApi } from '@/lib/api';
import { getI18n } from '@/lib/i18n';

export default async function AdminOverview() {
  const { locale, t } = await getI18n();
  const isEn = locale === 'en';
  const [{ data: campaigns }, { data: recentLogs }] = await Promise.all([
    serverApi<AdminCampaignSummary[]>('/api/v1/admin/campaigns'),
    serverApi<AdminAuditLogRow[]>('/api/v1/admin/audit-logs'),
  ]);

  const open = campaigns?.find((c) => c.status === 'OPEN') ?? campaigns?.[0] ?? null;
  const report = open ? (await serverApi<BakeryReport>(`/api/v1/admin/campaigns/${open.id}/bakery`)).data : null;
  const chf = (r: number) => `CHF ${formatChf(r, locale)}`;

  return (
    <div className="space-y-8">
      {/* Cockpit Title & New Campaign Action */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-950 sm:text-3xl">OK-Cockpit</h1>
          <p className="mt-0.5 text-xs text-stone-500">
            {isEn
              ? 'Central overview of your active campaign, incoming orders, bakery quantities, and delivery routes.'
              : 'Zentrale Übersicht über laufende Aktion, Bestelleingang, Backmengen und Lieferrouten.'}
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

      {/* Active / Latest Campaign Command Center */}
      {open ? (
        <DoubleBezelCard>
          <div className="space-y-6">
            <div className="flex flex-col gap-3 border-b border-stone-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={open.status} label={t(`status.${open.status}`)} />
                  <span className="text-xs font-medium text-stone-500">
                    {t('campaigns.delivery', { date: formatDate(open.deliveryDate, locale) })}
                  </span>
                </div>
                <Link href={`/admin/aktionen/${open.id}`} className="group inline-flex items-center gap-2">
                  <h2 className="text-2xl font-extrabold tracking-tight text-stone-950 transition-colors group-hover:text-brand">
                    {open.name}
                  </h2>
                  <span aria-hidden="true" className="text-stone-400 transition-transform group-hover:translate-x-0.5">
                    →
                  </span>
                </Link>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={`/api/v1/admin/campaigns/${open.id}/orders.csv`}
                  className="inline-flex min-h-[36px] items-center rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-100"
                >
                  {t('orders.csv')}
                </a>
                <a
                  href={`/api/v1/admin/campaigns/${open.id}/bakery.pdf`}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex min-h-[36px] items-center rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-100"
                >
                  {t('bakery.pdf')}
                </a>
              </div>
            </div>

            {/* Live KPI Metric Grid */}
            {report && (
              <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                <div className="rounded-2xl border border-stone-200/80 bg-stone-50/80 p-4">
                  <span className="text-xs font-semibold text-stone-500">{t('admin.overview.confirmed')}</span>
                  <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums text-stone-950">{report.orders}</p>
                  <span className="text-[11px] text-stone-500">{isEn ? 'confirmed households' : 'bestätigte Haushalte'}</span>
                </div>

                <div className="rounded-2xl border border-stone-200/80 bg-stone-50/80 p-4">
                  <span className="text-xs font-semibold text-stone-500">{t('admin.overview.pieces')}</span>
                  <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums text-brand">{report.pieces}</p>
                  <span className="text-[11px] text-stone-500">{isEn ? 'loaves to bake' : 'Stück total zu backen'}</span>
                </div>

                <div className="rounded-2xl border border-stone-200/80 bg-stone-50/80 p-4">
                  <span className="text-xs font-semibold text-stone-500">{t('admin.overview.total')}</span>
                  <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-emerald-700">
                    {chf(report.money.totalRappen)}
                  </p>
                  <span className="text-[11px] font-semibold text-emerald-700">
                    {t('admin.overview.donations')}: {chf(report.money.donationRappen)}
                  </span>
                </div>

                <div className="rounded-2xl border border-stone-200/80 bg-stone-50/80 p-4">
                  <span className="text-xs font-semibold text-stone-500">{t('admin.overview.outstanding')}</span>
                  <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-amber-700">{chf(report.money.openRappen)}</p>
                  <span className="text-[11px] text-stone-500">{isEn ? 'open payments' : 'noch offen (Rechnung / Tür)'}</span>
                </div>
              </div>
            )}

            {/* 4-Step Chronological Workflow Cards */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Link
                href={`/admin/aktionen/${open.id}`}
                className="group flex flex-col justify-between gap-2 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs transition-all hover:border-brand/50 hover:bg-stone-50/60"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 text-[11px] font-bold text-white">
                    1
                  </span>
                  <span aria-hidden="true" className="text-xs text-stone-400 transition-transform group-hover:translate-x-0.5">
                    →
                  </span>
                </div>
                <div>
                  <span className="block text-sm font-bold text-stone-950">{isEn ? 'Setup & Products' : 'Einrichtung & Angebot'}</span>
                  <span className="mt-0.5 block text-xs text-stone-500">
                    {isEn ? 'Products, postal codes, depots & texts' : 'Produkte, PLZ-Adressen, Startpunkte & Texte'}
                  </span>
                </div>
              </Link>

              <Link
                href={`/admin/aktionen/${open.id}/bestellungen`}
                className="group flex flex-col justify-between gap-2 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs transition-all hover:border-brand/50 hover:bg-stone-50/60"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 text-[11px] font-bold text-white">
                    2
                  </span>
                  <span aria-hidden="true" className="text-xs text-stone-400 transition-transform group-hover:translate-x-0.5">
                    →
                  </span>
                </div>
                <div>
                  <span className="block text-sm font-bold text-stone-950">{t('orders.title')}</span>
                  <span className="mt-0.5 block text-xs text-stone-500">
                    {isEn ? 'Search, mark paid, QR invoices & reminders' : 'Suchen, Zahlungen abhaken & QR-Rechnungen'}
                  </span>
                </div>
              </Link>

              <Link
                href={`/admin/aktionen/${open.id}/routen`}
                className="group flex flex-col justify-between gap-2 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs transition-all hover:border-brand/50 hover:bg-stone-50/60"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-on-brand">
                    3
                  </span>
                  <span aria-hidden="true" className="text-xs text-stone-400 transition-transform group-hover:translate-x-0.5">
                    →
                  </span>
                </div>
                <div>
                  <span className="block text-sm font-bold text-stone-950">{t('planning.title')}</span>
                  <span className="mt-0.5 block text-xs text-stone-500">
                    {isEn ? 'Auto-cluster on map, fine-tune & print sheets' : 'Auf Karte einteilen, optimieren & Routenblätter'}
                  </span>
                </div>
              </Link>

              <Link
                href={`/admin/aktionen/${open.id}/backstube`}
                className="group flex flex-col justify-between gap-2 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs transition-all hover:border-brand/50 hover:bg-stone-50/60"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 text-[11px] font-bold text-white">
                    4
                  </span>
                  <span aria-hidden="true" className="text-xs text-stone-400 transition-transform group-hover:translate-x-0.5">
                    →
                  </span>
                </div>
                <div>
                  <span className="block text-sm font-bold text-stone-950">{t('bakery.title')}</span>
                  <span className="mt-0.5 block text-xs text-stone-500">
                    {isEn ? 'Live kitchen display & crate packing lists' : 'Live-Küchenanzeige & Kisten-Rüstlisten'}
                  </span>
                </div>
              </Link>
            </div>
          </div>
        </DoubleBezelCard>
      ) : (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
          <h2 className="text-lg font-bold text-stone-950">{t('admin.overview.none')}</h2>
          <p className="mt-1 text-xs text-stone-500">
            {isEn ? 'Create your first campaign to get started.' : 'Lege eine neue Aktion an oder öffne einen bestehenden Entwurf.'}
          </p>
          <Link
            href="/admin/aktionen/neu"
            className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-brand px-4 py-2 text-xs font-bold text-on-brand shadow-xs"
          >
            + {t('campaigns.new')}
          </Link>
        </div>
      )}

      {/* Bottom Grid: All Campaigns & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <h3 className="text-sm font-bold text-stone-950">{t('campaigns.title')}</h3>
            <Link href="/admin/aktionen" className="text-xs font-semibold text-brand hover:underline">
              {isEn ? 'All campaigns →' : 'Alle Aktionen →'}
            </Link>
          </div>
          <div className="mt-2 divide-y divide-stone-100">
            {campaigns && campaigns.length > 0 ? (
              campaigns.slice(0, 5).map((c) => (
                <Link
                  key={c.id}
                  href={`/admin/aktionen/${c.id}`}
                  className="flex items-center justify-between rounded-lg px-2 py-3 transition-colors hover:bg-stone-50"
                >
                  <div className="space-y-0.5">
                    <span className="block text-xs font-bold text-stone-900">{c.name}</span>
                    <span className="block text-[11px] text-stone-500">
                      {t('campaigns.delivery', { date: formatDate(c.deliveryDate, locale, false) })} ·{' '}
                      {t('campaigns.orders', { count: c.orderCount })}
                    </span>
                  </div>
                  <StatusBadge status={c.status} label={t(`status.${c.status}`)} />
                </Link>
              ))
            ) : (
              <p className="py-4 text-xs text-stone-500">{t('campaigns.empty')}</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <h3 className="text-sm font-bold text-stone-950">{t('audit.title')}</h3>
            <Link href="/admin/protokoll" className="text-xs font-semibold text-brand hover:underline">
              {isEn ? 'Full log →' : 'Protokoll öffnen →'}
            </Link>
          </div>
          <div className="mt-2 divide-y divide-stone-100">
            {recentLogs && recentLogs.length > 0 ? (
              recentLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="flex items-center justify-between px-2 py-2.5 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-stone-800">{log.action}</span>
                      {log.entity && (
                        <span className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                          {log.entity}
                          {log.entityId ? ` #${log.entityId}` : ''}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-stone-500">{log.user ? log.user.displayName || log.user.username : 'System'}</span>
                  </div>
                  <span className="text-[11px] tabular-nums text-stone-400">
                    {new Date(log.createdAt).toLocaleDateString(locale === 'de' ? 'de-CH' : 'en-GB', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))
            ) : (
              <p className="py-4 text-xs text-stone-500">{t('audit.empty')}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
