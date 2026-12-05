'use client';

import { useState } from 'react';
import Link from 'next/link';
import { translator, type Brand, type Locale, type PublicCampaign } from '@zopf/shared';
import { OrderForm } from '@/components/order/OrderForm';
import { OrderShareActions } from '@/components/OrderShareActions';
import { api, errorMessage } from '@/lib/client';

export function NewOrder({
  locale,
  campaign,
  brand,
  preselectedSizeId,
  preselectedQuantities,
}: {
  locale: Locale;
  campaign: PublicCampaign;
  brand?: Brand | null;
  preselectedSizeId?: number;
  preselectedQuantities?: Record<number, number>;
}) {
  const t = translator(locale);
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (sentTo) {
    return (
      <div className="reveal-up max-w-2xl space-y-6">
        <div role="status" className="bezel-shell">
          <div className="bezel-core space-y-6 p-6 sm:p-9">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
              </svg>
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">{t('order.sent.title')}</h2>
              <p className="text-base leading-relaxed text-stone-700">{t('order.sent.text', { email: sentTo })}</p>
            </div>

            <ol className="space-y-2.5 rounded-2xl border border-stone-200/90 bg-stone-50 p-4 text-sm text-stone-800">
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-on-brand">
                  1
                </span>
                <span className="font-semibold">{t('checkout.sentStep1', { email: sentTo })}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-on-brand">
                  2
                </span>
                <span>{t('checkout.sentStep2')}</span>
              </li>
            </ol>

            <p className="border-t border-stone-200/90 pt-4 text-xs font-medium text-stone-500">{t('order.sent.spam')}</p>

            <div>
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-stone-300 bg-white px-5 py-2 text-xs font-bold text-stone-800 transition-colors hover:bg-stone-50"
              >
                ← {t('ui.backHome')}
              </Link>
            </div>
          </div>
        </div>

        <OrderShareActions
          locale={locale}
          campaignName={campaign.name}
          deliveryDate={campaign.deliveryDate}
          deliveryTimeText={campaign.deliveryTimeText}
          orgName={brand?.orgName}
        />
      </div>
    );
  }

  return (
    <OrderForm
      locale={locale}
      campaign={campaign}
      brand={brand}
      preselectedSizeId={preselectedSizeId}
      preselectedQuantities={preselectedQuantities}
      onSubmit={async (change, extra) => {
        const result = await api('/api/v1/public/orders', 'POST', { ...change, ...extra });
        if (!result.ok) return errorMessage(locale, result);
        setSentTo(extra.email);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return null;
      }}
    />
  );
}
