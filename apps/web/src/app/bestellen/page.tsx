import Link from 'next/link';
import { formatDate, type PublicCampaign } from '@zopf/shared';
import { serverApi } from '@/lib/api';
import { getDynamicBrand } from '@/lib/brand';
import { getI18n } from '@/lib/i18n';
import { NewOrder } from './NewOrder';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('order.title') };
}

function parsePreselectedItems(itemsParam?: string, sizeParam?: string): Record<number, number> | undefined {
  const result: Record<number, number> = {};

  if (itemsParam) {
    for (const part of itemsParam.split(',')) {
      const match = /^(\d+):(\d+)$/.exec(part.trim());
      if (match) {
        const id = Number(match[1]);
        const qty = Math.min(99, Math.max(0, Number(match[2])));
        if (qty > 0) result[id] = qty;
      }
    }
  } else if (sizeParam && /^\d+$/.test(sizeParam)) {
    result[Number(sizeParam)] = 1;
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

export default async function OrderPage({ searchParams }: { searchParams: Promise<{ size?: string; items?: string }> }) {
  const [{ size, items }, brand, { locale, t }] = await Promise.all([searchParams, getDynamicBrand(), getI18n()]);
  const { data } = await serverApi<{ campaign: PublicCampaign | null }>(`/api/v1/public/campaign?locale=${locale}`);
  const campaign = data?.campaign;
  const open = campaign && campaign.status === 'OPEN' && new Date(campaign.orderDeadline) > new Date() && campaign.products.length > 0;

  const preselectedQuantities = parsePreselectedItems(items, size);

  return (
    <section className="space-y-10 pb-8">
      {/* Editorial order header */}
      <div className="space-y-3 border-b border-stone-200/85 pb-6">
        <Link
          href="/"
          className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-semibold text-stone-500 transition-colors hover:text-brand"
        >
          <span aria-hidden="true">←</span>
          <span>{t('checkout.back')}</span>
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-[-0.025em] text-stone-950 sm:text-4xl">{t('order.title')}</h1>
            {campaign && (
              <p className="mt-1.5 text-sm text-stone-600">
                {campaign.name} ·{' '}
                <strong className="font-semibold text-stone-900">
                  {t('checkout.deliveryInfo', { date: formatDate(campaign.deliveryDate, locale) })}
                </strong>
                {campaign.deliveryTimeText ? ` (${campaign.deliveryTimeText})` : ''}
              </p>
            )}
          </div>
          {brand.causeTitle && (
            <span className="inline-flex w-fit items-center rounded-full border border-stone-200/90 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-800 shadow-2xs">
              {t('hero.causeBadge', { cause: brand.causeTitle })}
            </span>
          )}
        </div>
      </div>

      {open ? (
        <NewOrder locale={locale} campaign={campaign} brand={brand} preselectedQuantities={preselectedQuantities} />
      ) : (
        <div className="bezel-shell max-w-lg">
          <div className="bezel-core p-6 sm:p-8">
            <p className="text-base font-medium text-stone-700">{t('order.closed')}</p>
            <Link
              href="/"
              className="mt-5 inline-flex min-h-[46px] items-center justify-center rounded-full bg-brand px-6 py-2.5 text-sm font-bold text-on-brand shadow-xs transition-all hover:brightness-110"
            >
              ← {t('ui.backHome')}
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
