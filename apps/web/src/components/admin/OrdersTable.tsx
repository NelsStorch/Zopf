'use client';

import { useMemo, useState } from 'react';
import { formatChf, formatDate, PAID_VIA, translator, type AdminOrderRow, type Locale, type PaidVia } from '@zopf/shared';
import { api, errorMessage } from '@/lib/client';
import { Button, inputClass, Notice } from './ui';

type Filter = 'all' | 'open' | 'paid' | 'pending' | 'cancelled';

const matches: Record<Filter, (o: AdminOrderRow) => boolean> = {
  all: () => true,
  open: (o) => o.status === 'CONFIRMED' && o.paymentStatus === 'OPEN',
  paid: (o) => o.status === 'CONFIRMED' && o.paymentStatus === 'PAID',
  pending: (o) => o.status === 'PENDING_CONFIRMATION',
  cancelled: (o) => o.status === 'CANCELLED',
};

/**
 * High-efficiency workbench for orders: search, filter, tick off payments,
 * trigger payment reminders, cancel orders, download invoices.
 */
export function OrdersTable({ locale, initial }: { locale: Locale; initial: AdminOrderRow[] }) {
  const t = translator(locale);
  const chf = (r: number) => `CHF ${formatChf(r, locale)}`;
  const [orders, setOrders] = useState(initial);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [via, setVia] = useState<PaidVia>('BANK');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (!matches[filter](o)) return false;
      if (!q) return true;
      const amount = formatChf(o.totalRappen, locale);
      return [o.number ?? '', o.customerName, o.address, o.email, o.phone ?? '', amount, o.routeName ?? ''].some((v) =>
        v.toLowerCase().includes(q)
      );
    });
  }, [orders, filter, query, locale]);

  const merge = (changed: AdminOrderRow[]) => setOrders((all) => all.map((o) => changed.find((c) => c.id === o.id) ?? o));

  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function setPayment(order: AdminOrderRow, paid: boolean) {
    const result = await api<AdminOrderRow>(
      `/api/v1/admin/orders/${order.id}/payment`,
      'PUT',
      paid ? { status: 'PAID', via } : { status: 'OPEN' }
    );
    if (result.ok && result.data) merge([result.data]);
    else setNotice({ kind: 'error', text: errorMessage(locale, result) });
  }

  async function cancel(order: AdminOrderRow) {
    if (!window.confirm(t('orders.cancelConfirm', { number: order.number ?? order.customerName }))) return;
    const result = await api<AdminOrderRow>(`/api/v1/admin/orders/${order.id}/cancel`, 'POST');
    if (result.ok && result.data) merge([result.data]);
    else setNotice({ kind: 'error', text: errorMessage(locale, result) });
  }

  async function bulkPaid() {
    setBusy(true);
    const result = await api<{ updated: number; rows: AdminOrderRow[] }>('/api/v1/admin/orders/payments', 'POST', {
      ids: [...selected],
      via,
    });
    setBusy(false);
    if (!result.ok || !result.data) return setNotice({ kind: 'error', text: errorMessage(locale, result) });
    merge(result.data.rows);
    setSelected(new Set());
    setNotice({ kind: 'ok', text: t('orders.paidDone', { count: result.data.updated }) });
  }

  async function reminders() {
    if (!window.confirm(t('orders.remindersConfirm', { count: selected.size }))) return;
    setBusy(true);
    const result = await api<{ sent: number; skipped: number; rows: AdminOrderRow[] }>('/api/v1/admin/orders/reminders', 'POST', {
      ids: [...selected],
    });
    setBusy(false);
    if (!result.ok || !result.data) return setNotice({ kind: 'error', text: errorMessage(locale, result) });
    merge(result.data.rows);
    setSelected(new Set());
    setNotice({ kind: 'ok', text: t('orders.remindersDone', { sent: result.data.sent, skipped: result.data.skipped }) });
  }

  const filters: Filter[] = ['all', 'open', 'paid', 'pending', 'cancelled'];
  const count = (f: Filter) => orders.filter(matches[f]).length;
  const day = (iso: string) => formatDate(iso, locale, false);

  return (
    <div className="space-y-4">
      {/* Top Filter Pills + Instant Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-stone-200/90 bg-stone-100/80 p-1">
          {filters.map((f) => {
            const active = filter === f;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  active ? 'bg-white text-stone-950 shadow-2xs' : 'text-stone-600 hover:text-stone-950'
                }`}
              >
                {t(`orders.filter.${f}`)} ({count(f)})
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:max-w-sm">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('orders.search')}
            aria-label={t('orders.search')}
            className={`${inputClass} pl-9`}
          />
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
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </div>
      </div>

      {/* Multi-Selection Batch Actions Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
          selected.size > 0 ? 'border-brand/40 bg-brand/[0.04] shadow-xs' : 'border-stone-200/90 bg-white shadow-2xs'
        }`}
      >
        <div className="flex items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-stone-800">
            <input
              type="checkbox"
              checked={visible.length > 0 && visible.every((o) => selected.has(o.id))}
              onChange={(e) => setSelected(e.target.checked ? new Set(visible.map((o) => o.id)) : new Set())}
              className="h-4 w-4 rounded border-stone-300 accent-brand focus:ring-brand"
            />
            <span>{t('orders.selectAll')}</span>
          </label>
          <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-stone-700">
            {t('orders.selected', { count: selected.size })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={via}
            onChange={(e) => setVia(e.target.value as PaidVia)}
            aria-label={t('orders.col.payment')}
            className="h-9 rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-800 shadow-2xs"
          >
            {PAID_VIA.map((v) => (
              <option key={v} value={v}>
                {t(`orders.via.${v}`)}
              </option>
            ))}
          </select>
          <Button variant="primary" disabled={busy || selected.size === 0} onClick={bulkPaid}>
            ✓ {t('orders.markPaid')}
          </Button>
          <Button disabled={busy || selected.size === 0} onClick={reminders}>
            {t('orders.sendReminders')}
          </Button>
        </div>
      </div>

      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}

      {/* Orders Table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead className="border-b border-stone-100 bg-stone-50/90 text-[11px] font-bold uppercase tracking-wider text-stone-500">
              <tr>
                <th className="w-8 px-3.5 py-3" />
                <th className="px-3.5 py-3">{t('orders.col.number')}</th>
                <th className="px-3.5 py-3">{t('orders.col.customer')}</th>
                <th className="px-3.5 py-3">{t('orders.col.items')}</th>
                <th className="px-3.5 py-3 text-right">{t('orders.col.total')}</th>
                <th className="px-3.5 py-3">{t('orders.col.payment')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {visible.map((o) => {
                const isConfirmed = o.status === 'CONFIRMED';
                const isPaid = o.paymentStatus === 'PAID';

                return (
                  <tr key={o.id} className={`transition-colors hover:bg-stone-50/70 ${isConfirmed ? '' : 'bg-stone-50/40 text-stone-400'}`}>
                    <td className="px-3.5 py-3.5 align-top">
                      <input
                        type="checkbox"
                        checked={selected.has(o.id)}
                        onChange={() => toggle(o.id)}
                        aria-label={o.number ?? o.customerName}
                        className="h-4 w-4 cursor-pointer rounded border-stone-300 accent-brand focus:ring-brand"
                      />
                    </td>

                    <td className="whitespace-nowrap px-3.5 py-3.5 align-top">
                      <span className="font-mono font-bold text-stone-950">{o.number ?? '-'}</span>
                      {!isConfirmed && (
                        <span className="mt-1 block">
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              o.status === 'CANCELLED' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {t(o.status === 'CANCELLED' ? 'orders.cancelled' : 'orders.pending')}
                          </span>
                        </span>
                      )}
                      {o.status !== 'CANCELLED' && o.paymentStatus === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => cancel(o)}
                          className="mt-1.5 block cursor-pointer text-[11px] font-medium text-red-600 hover:underline"
                        >
                          {t('orders.cancel')}
                        </button>
                      )}
                    </td>

                    <td className="px-3.5 py-3.5 align-top">
                      <div className="space-y-0.5">
                        <span className="block font-bold text-stone-950">{o.customerName}</span>
                        <span className="block text-stone-700">{o.address}</span>
                        <span className="block text-[11px] text-stone-500">
                          {o.email}
                          {o.phone && ` · ${o.phone}`}
                        </span>
                        {(o.addressManual || !o.hasLocation) && (
                          <span className="mt-1 inline-block rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                            {[o.addressManual && t('orders.manual'), !o.hasLocation && t('orders.noLocation')].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        {o.notes && <p className="mt-1 text-[11px] italic text-stone-600">«{o.notes}»</p>}
                      </div>
                    </td>

                    <td className="px-3.5 py-3.5 align-top">
                      <div className="space-y-1">
                        <span className="block font-medium text-stone-900">{o.items}</span>
                        {o.routeName && (
                          <span className="inline-block rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-stone-800">
                            {o.routeName}
                          </span>
                        )}
                        {o.deliveryStatus !== 'PENDING' && (
                          <span
                            className={`block text-[11px] font-bold ${
                              o.deliveryStatus === 'DELIVERED' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {o.deliveryStatus === 'DELIVERED' ? `✓ ${t('orders.delivered')}` : `✗ ${t('orders.notHome')}`}
                          </span>
                        )}
                        {o.deliveryNote && <span className="block text-[11px] text-brand">✎ {o.deliveryNote}</span>}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-3.5 py-3.5 text-right align-top tabular-nums">
                      <span className="text-sm font-extrabold text-stone-950">{chf(o.totalRappen)}</span>
                      {o.donationRappen > 0 && (
                        <span className="block text-[11px] font-semibold text-emerald-700">+{chf(o.donationRappen)}</span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-3.5 py-3.5 align-top">
                      <div className="space-y-1.5">
                        <span className="inline-block rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                          {t(o.paymentMethod === 'QR_INVOICE' ? 'orders.qr' : 'orders.onDelivery')}
                        </span>
                        {isConfirmed && (
                          <div className="space-y-1">
                            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold">
                              <input
                                type="checkbox"
                                checked={isPaid}
                                onChange={(e) => setPayment(o, e.target.checked)}
                                className="h-3.5 w-3.5 rounded border-stone-300 accent-brand focus:ring-brand"
                              />
                              <span className={isPaid ? 'text-emerald-800' : 'text-amber-800'}>
                                {isPaid ? `${t('orders.paid')}${o.paidVia ? ` (${t(`orders.via.${o.paidVia}`)})` : ''}` : t('orders.open')}
                              </span>
                            </label>

                            {o.lastReminderAt && !isPaid && (
                              <span className="block text-[10px] text-stone-500">
                                {t('orders.reminded', { date: day(o.lastReminderAt) })}
                              </span>
                            )}

                            {o.paymentMethod === 'QR_INVOICE' && (
                              <a
                                href={`/api/v1/admin/orders/${o.id}/invoice`}
                                target="_blank"
                                rel="noopener"
                                className="block text-[11px] font-semibold text-brand hover:underline"
                              >
                                {t('orders.invoice')} (PDF) ↗
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
