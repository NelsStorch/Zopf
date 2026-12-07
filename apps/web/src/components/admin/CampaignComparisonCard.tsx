import { formatChf, translator, type CampaignComparison, type Locale } from '@zopf/shared';

/** Closing figures: income per way of payment, and this campaign next to the previous one. */
export function CampaignComparisonCard({ locale, comparison }: { locale: Locale; comparison: CampaignComparison }) {
  const t = translator(locale);
  const chf = (r: number) => `CHF ${formatChf(r, locale)}`;
  const { current, previous } = comparison;

  const delta = (now: number, before: number) => {
    if (before === 0) return null;
    const pct = Math.round(((now - before) / before) * 100);
    return (
      <span className={`ml-2 text-xs font-bold ${pct >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
        {pct >= 0 ? '+' : ''}
        {pct}%
      </span>
    );
  };

  const rows: { label: string; now: number; before?: number; money: boolean }[] = [
    { label: t('admin.overview.confirmed'), now: current.orders, before: previous?.orders, money: false },
    { label: t('admin.overview.pieces'), now: current.pieces, before: previous?.pieces, money: false },
    { label: t('admin.overview.total'), now: current.totalRappen, before: previous?.totalRappen, money: true },
    { label: t('admin.overview.donations'), now: current.donationRappen, before: previous?.donationRappen, money: true },
  ];

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <h2 className="text-sm font-extrabold text-stone-950">{t('comparison.byPayment')}</h2>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt className="text-stone-500">{t('comparison.bank')}</dt>
          <dd className="text-right font-semibold tabular-nums">{chf(current.paidRappen.BANK)}</dd>
          <dt className="text-stone-500">{t('comparison.cash')}</dt>
          <dd className="text-right font-semibold tabular-nums">{chf(current.paidRappen.CASH)}</dd>
          <dt className="text-stone-500">TWINT</dt>
          <dd className="text-right font-semibold tabular-nums">{chf(current.paidRappen.TWINT)}</dd>
          <dt className="text-stone-500">{t('admin.overview.outstanding')}</dt>
          <dd className="text-right font-semibold tabular-nums text-amber-700">{chf(current.openRappen)}</dd>
        </dl>
      </div>

      <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <h2 className="text-sm font-extrabold text-stone-950">
          {previous ? t('comparison.title', { name: previous.name }) : t('comparison.titleNone')}
        </h2>
        {previous ? (
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="text-xs text-stone-500">
                <th className="text-left font-semibold" />
                <th className="text-right font-semibold">{current.name}</th>
                <th className="text-right font-semibold">{previous.name}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-t border-stone-100">
                  <td className="py-1 text-stone-500">{row.label}</td>
                  <td className="py-1 text-right font-semibold tabular-nums">
                    {row.money ? chf(row.now) : row.now}
                    {row.before !== undefined && delta(row.now, row.before)}
                  </td>
                  <td className="py-1 text-right tabular-nums text-stone-600">
                    {row.before === undefined ? '' : row.money ? chf(row.before) : row.before}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-sm text-stone-500">{t('comparison.none')}</p>
        )}
      </div>
    </div>
  );
}
