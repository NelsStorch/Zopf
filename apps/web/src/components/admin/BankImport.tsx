'use client';

import { type ChangeEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatChf, formatDate, translator, type BankEntry, type Locale } from '@zopf/shared';
import { api, errorMessage } from '@/lib/client';
import { Button, Notice } from './ui';

/** File as base64 without the data-URL prefix (the WAF must not see raw XML). */
export function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Bank file from e-banking (camt.054, also camt.053; XML or ZIP): shows each credit
 * with the order it belongs to. Fitting ones are ticked; nothing is booked before
 * the admin confirms.
 */
export function BankImport({ locale, campaignId }: { locale: Locale; campaignId: number }) {
  const t = translator(locale);
  const router = useRouter();
  const chf = (r: number) => `CHF ${formatChf(r, locale)}`;
  const [entries, setEntries] = useState<BankEntry[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 7_500_000) {
      setNotice({ kind: 'error', text: t('bank.tooLarge') });
      return;
    }
    setBusy(true);
    setNotice(null);
    const result = await api<{ entries: BankEntry[] }>(`/api/v1/admin/campaigns/${campaignId}/bank-file`, 'POST', {
      filename: file.name,
      contentBase64: await readBase64(file),
    });
    setBusy(false);
    if (!result.ok || !result.data) {
      setNotice({ kind: 'error', text: errorMessage(locale, result) });
      return;
    }
    setEntries(result.data.entries);
    setSelected(new Set(result.data.entries.filter((e) => e.status === 'match').map((e) => e.key)));
  }

  async function book() {
    if (!entries) return;
    const items = entries.filter((e) => selected.has(e.key) && e.order).map((e) => ({ orderId: e.order!.id, bookedAt: e.bookedAt }));
    if (items.length === 0) return;
    setBusy(true);
    const result = await api<{ updated: number }>(`/api/v1/admin/campaigns/${campaignId}/bank-payments`, 'POST', { items });
    setBusy(false);
    if (!result.ok || !result.data) {
      setNotice({ kind: 'error', text: errorMessage(locale, result) });
      return;
    }
    setNotice({ kind: 'ok', text: t('bank.booked', { count: result.data.updated }) });
    setEntries(null);
    router.refresh();
  }

  const toggle = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const statusClass: Record<BankEntry['status'], string> = {
    match: 'text-emerald-700',
    amount_differs: 'text-amber-700',
    already_paid: 'text-stone-500',
    duplicate: 'text-amber-700',
    unknown: 'text-red-700',
  };

  return (
    <section className="space-y-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-stone-950">{t('bank.title')}</h2>
          <p className="text-xs text-stone-500">{t('bank.intro')}</p>
        </div>
        <label className="inline-flex min-h-[38px] cursor-pointer items-center rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-800 shadow-2xs hover:bg-stone-50">
          {busy ? t('common.loading') : t('bank.choose')}
          <input
            type="file"
            accept=".xml,.zip,application/xml,text/xml,application/zip"
            className="sr-only"
            onChange={upload}
            disabled={busy}
          />
        </label>
      </div>

      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}

      {entries &&
        (entries.length === 0 ? (
          <p className="text-sm text-stone-500">{t('bank.empty')}</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-stone-500">
                    <th className="w-8" />
                    <th className="font-semibold">{t('bank.date')}</th>
                    <th className="font-semibold">{t('bank.amount')}</th>
                    <th className="font-semibold">{t('bank.payer')}</th>
                    <th className="font-semibold">{t('bank.order')}</th>
                    <th className="font-semibold">{t('bank.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => {
                    const selectable = entry.order !== null && (entry.status === 'match' || entry.status === 'amount_differs');
                    return (
                      <tr key={entry.key} className="border-t border-stone-100 align-top">
                        <td className="py-1.5">
                          <input
                            type="checkbox"
                            aria-label={t('bank.select')}
                            disabled={!selectable}
                            checked={selected.has(entry.key)}
                            onChange={() => toggle(entry.key)}
                          />
                        </td>
                        <td className="py-1.5 whitespace-nowrap">{entry.bookedAt ? formatDate(entry.bookedAt, locale) : ''}</td>
                        <td className="py-1.5 whitespace-nowrap tabular-nums">
                          {entry.currency === 'CHF'
                            ? chf(entry.amountRappen)
                            : `${entry.currency} ${formatChf(entry.amountRappen, locale)}`}
                        </td>
                        <td className="py-1.5">
                          {entry.debtor ?? ''}
                          {entry.text && <span className="block text-xs text-stone-500">{entry.text}</span>}
                        </td>
                        <td className="py-1.5">
                          {entry.order ? (
                            <>
                              {entry.order.number} · {entry.order.customerName}
                              <span className="block text-xs text-stone-500">{chf(entry.order.totalRappen)}</span>
                            </>
                          ) : (
                            <span className="text-xs text-stone-500">{entry.reference ?? ''}</span>
                          )}
                        </td>
                        <td className={`py-1.5 text-xs font-bold ${statusClass[entry.status]}`}>{t(`bank.status.${entry.status}`)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={busy || selected.size === 0} onClick={book}>
                {t('bank.book', { count: selected.size })}
              </Button>
              <Button onClick={() => setEntries(null)}>{t('common.cancel')}</Button>
            </div>
          </>
        ))}
    </section>
  );
}
