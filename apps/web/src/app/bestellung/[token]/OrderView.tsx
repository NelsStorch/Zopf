'use client';

import { useState } from 'react';
import Link from 'next/link';
import { formatChf, formatDate, translator, type Brand, type Locale, type PublicCampaign, type PublicOrder } from '@zopf/shared';
import { formatAddress } from '@/components/AddressSearch';
import { OrderForm } from '@/components/order/OrderForm';
import { OrderShareActions } from '@/components/OrderShareActions';
import { api, errorMessage } from '@/lib/client';

export function OrderView({
  locale,
  token,
  initial,
  campaign,
  justConfirmed,
  brand,
}: {
  locale: Locale;
  token: string;
  initial: PublicOrder;
  campaign: PublicCampaign | null;
  justConfirmed: boolean;
  brand?: Brand | null;
}) {
  const t = translator(locale);
  const chf = (rappen: number) => `CHF ${formatChf(rappen, locale)}`;
  const [order, setOrder] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(
    justConfirmed ? { kind: 'ok', text: t('mail.confirmed.intro') } : null
  );

  const deadline = new Date(order.campaign.orderDeadline).toLocaleString(locale === 'de' ? 'de-CH' : 'en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Europe/Zurich',
  });

  async function confirmCancel() {
    setCancelling(true);
    const result = await api<PublicOrder>(`/api/v1/public/orders/${token}/cancel`, 'POST');
    setCancelling(false);
    setConfirmingCancel(false);
    if (result.ok && result.data) {
      setOrder(result.data);
    } else {
      setNotice({ kind: 'error', text: errorMessage(locale, result) });
    }
  }

  const isPaid = order.paymentStatus === 'PAID';
  const isCancelled = order.status === 'CANCELLED';

  if (editing && campaign && !isPaid) {
    return (
      <section className="space-y-8 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/85 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">{t('order.view.edit')}</h1>
          <button
            type="button"
            className="inline-flex min-h-[38px] cursor-pointer items-center rounded-full border border-stone-300 bg-white px-4 py-1.5 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-50"
            onClick={() => setEditing(false)}
          >
            {t('common.cancel')}
          </button>
        </div>
        <OrderForm
          locale={locale}
          campaign={campaign}
          existing={order}
          brand={brand}
          onSubmit={async (change) => {
            const result = await api<PublicOrder>(`/api/v1/public/orders/${token}`, 'PUT', change);
            if (!result.ok || !result.data) return errorMessage(locale, result);
            setOrder(result.data);
            setEditing(false);
            setNotice({ kind: 'ok', text: t('order.view.saved') });
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return null;
          }}
        />
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-4xl space-y-8 pb-8">
      {/* Header with Order Number and Status */}
      <div className="flex flex-col gap-4 border-b border-stone-200/85 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Link
            href="/"
            className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-semibold text-stone-500 transition-colors hover:text-brand"
          >
            <span aria-hidden="true">←</span>
            <span>{t('ui.backHome')}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold text-stone-500">{t('checkout.receiptLabel')}</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isCancelled ? 'bg-stone-200 text-stone-700' : 'bg-emerald-100 text-emerald-900'
              }`}
            >
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${isCancelled ? 'bg-stone-500' : 'bg-emerald-600'}`} />
              {isCancelled ? t('order.view.cancelled') : t('orderView.statusConfirmed')}
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-[-0.02em] text-stone-950 sm:text-4xl">
            {t('order.view.title', { number: order.number ?? '' })}
          </h1>
        </div>

        {order.paymentMethod === 'QR_INVOICE' && order.status === 'CONFIRMED' && (
          <a
            href={`/api/v1/public/orders/${token}/invoice`}
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-xs font-bold text-on-brand shadow-xs transition-all hover:brightness-110 active:scale-[0.98]"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6M12 18v-6M9 15l3 3 3-3" />
            </svg>
            <span>{t('invoice.download')}</span>
          </a>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-2xl border p-4 text-sm font-medium ${
            notice.kind === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Delivery Schedule Banner (uses brand colour without hardcoded club hex) */}
      <div className="rounded-3xl bg-brand p-6 text-on-brand shadow-xs sm:p-8">
        <span className="text-xs font-semibold opacity-80">{t('orderView.scheduleLabel')}</span>
        <h2 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
          {t('mail.delivery', { date: formatDate(order.campaign.deliveryDate, locale) })}
        </h2>
        {order.campaign.deliveryTimeText && (
          <p className="mt-1.5 text-sm opacity-90">{t('home.deliveryTime', { time: order.campaign.deliveryTimeText })}</p>
        )}
      </div>

      {/* Summary of Items */}
      <div className="bezel-shell">
        <div className="bezel-core overflow-hidden">
          <div className="border-b border-stone-100 bg-stone-50/75 px-6 py-4">
            <h2 className="font-sans text-sm font-bold text-stone-700">{t('summary.items')}</h2>
          </div>
          <div className="divide-y divide-stone-100 px-6 py-3">
            {order.items.map((item) => (
              <div key={`${item.productName}-${item.sizeLabel}`} className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="font-medium text-stone-800">
                  <span className="font-bold tabular-nums text-stone-950">{item.quantity} ×</span> {item.productName} ({item.sizeLabel})
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-stone-900">{chf(item.quantity * item.unitPriceRappen)}</span>
              </div>
            ))}

            {order.donationRappen > 0 && (
              <div className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="font-semibold text-emerald-800">{t('summary.donation')}</span>
                <span className="shrink-0 font-bold tabular-nums text-emerald-800">+{chf(order.donationRappen)}</span>
              </div>
            )}

            <div className="flex items-baseline justify-between pb-2 pt-4">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-500">{t('summary.total')}</span>
              <span className="text-2xl font-extrabold tracking-tight tabular-nums text-stone-950">{chf(order.totalRappen)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Details Grid */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500">{t('summary.address')}</span>
          <p className="mt-2 text-sm font-bold text-stone-950">{formatAddress(order.address)}</p>
          {order.notes && <p className="mt-2 text-xs italic text-stone-600">«{order.notes}»</p>}
        </div>

        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500">{t('order.view.contact')}</span>
          <p className="mt-2 text-sm font-bold text-stone-950">{order.customerName}</p>
          <p className="mt-0.5 text-xs text-stone-600">{order.email}</p>
          {order.phone && <p className="mt-0.5 text-xs text-stone-600">{order.phone}</p>}
        </div>

        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500">{t('order.view.payment')}</span>
          <p className="mt-2 text-sm font-bold text-stone-950">
            {t(order.paymentMethod === 'QR_INVOICE' ? 'order.payment.qr' : 'order.payment.onDelivery')}
          </p>
          <div className="mt-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isPaid ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
              }`}
            >
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${isPaid ? 'bg-emerald-600' : 'bg-amber-600'}`} />
              {t(isPaid ? 'order.view.paid' : 'order.view.open')}
            </span>
          </div>
        </div>
      </div>

      {/* Editing & Actions */}
      {order.status === 'CONFIRMED' && (
        <div className="rounded-2xl border border-stone-200/90 bg-stone-100/75 p-5 sm:p-6">
          {isPaid ? (
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">
                ✓
              </span>
              <p className="text-sm font-medium text-stone-700">{t('order.view.paidLocked')}</p>
            </div>
          ) : order.editable ? (
            <div className="space-y-4">
              <p className="text-xs font-medium text-stone-600">{t('mail.manageUntil', { date: deadline })}</p>

              {confirmingCancel ? (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50/90 p-4">
                  <span className="text-sm font-semibold text-red-900">{t('order.view.cancelConfirm')}</span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={confirmCancel}
                      className="min-h-[38px] cursor-pointer rounded-full bg-red-600 px-4 py-1.5 text-xs font-bold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
                    >
                      {cancelling ? t('common.loading') : t('orderView.confirmCancelBtn')}
                    </button>
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={() => setConfirmingCancel(false)}
                      className="min-h-[38px] cursor-pointer rounded-full border border-stone-300 bg-white px-4 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {campaign && (
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className="min-h-[42px] cursor-pointer rounded-full bg-brand px-5 py-2 text-xs font-bold text-on-brand shadow-xs transition-all hover:brightness-110 active:scale-[0.98]"
                    >
                      {t('order.view.edit')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmingCancel(true)}
                    className="min-h-[42px] cursor-pointer rounded-full border border-red-200 bg-white px-5 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-50"
                  >
                    {t('order.view.cancel')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-stone-600">{t('order.view.locked')}</p>
          )}
        </div>
      )}

      {/* Calendar (.ics) & Neighbour Share Actions */}
      {order.status === 'CONFIRMED' && (
        <OrderShareActions
          locale={locale}
          campaignName={order.campaign.name}
          deliveryDate={order.campaign.deliveryDate}
          deliveryTimeText={order.campaign.deliveryTimeText}
          orderNumber={order.number}
          addressText={formatAddress(order.address)}
          orgName={brand?.orgName}
        />
      )}
    </section>
  );
}
