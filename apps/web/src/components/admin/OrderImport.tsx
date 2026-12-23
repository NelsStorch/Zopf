'use client';

import { type ChangeEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { translator, type Locale, type OrderImportResult } from '@zopf/shared';
import { api, errorMessage } from '@/lib/client';
import { readBase64 } from './BankImport';
import { Button, Field, inputClass, Notice } from './ui';

/** Orders from a CSV list into a draft: shows what would come in, stores it only on the second click. */
export function OrderImport({ locale, campaignId, productName }: { locale: Locale; campaignId: number; productName: string }) {
  const t = translator(locale);
  const router = useRouter();
  const [product, setProduct] = useState(productName);
  const [content, setContent] = useState<string | null>(null);
  const [preview, setPreview] = useState<OrderImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function send(contentBase64: string, apply: boolean) {
    setBusy(true);
    setNotice(null);
    const result = await api<OrderImportResult>(`/api/v1/admin/campaigns/${campaignId}/import`, 'POST', {
      contentBase64,
      productName: product,
      apply,
    });
    setBusy(false);
    if (!result.ok || !result.data) {
      setPreview(null);
      setNotice({ kind: 'error', text: errorMessage(locale, result) });
      return;
    }
    if (!result.data.applied) {
      setPreview(result.data);
      return;
    }
    setPreview(null);
    setContent(null);
    setNotice({
      kind: 'ok',
      text: t('import.done', { count: result.data.orders, updated: result.data.updated, without: result.data.withoutLocation }),
    });
    router.refresh();
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const base64 = await readBase64(file);
    setContent(base64);
    await send(base64, false);
  }

  return (
    <section className="space-y-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
      <div>
        <h2 className="text-sm font-extrabold text-stone-950">{t('import.title')}</h2>
        <p className="text-xs text-stone-500">{t('import.intro')}</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t('import.product')}>
          <input value={product} maxLength={120} onChange={(e) => setProduct(e.target.value)} className={inputClass} />
        </Field>
        <label
          className={`inline-flex min-h-[38px] items-center rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-800 shadow-2xs ${
            product.trim() ? 'cursor-pointer hover:bg-stone-50' : 'cursor-not-allowed opacity-50'
          }`}
        >
          {busy ? t('common.loading') : t('import.choose')}
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={choose} disabled={busy || !product.trim()} />
        </label>
      </div>

      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}

      {preview && content && (
        <div className="space-y-2 text-sm text-stone-800">
          <p className="font-semibold">
            {t('import.preview', { orders: preview.orders, pieces: preview.pieces, updated: preview.updated, skipped: preview.skipped })}
          </p>
          {preview.products.length > 0 && (
            <p>{t('import.products', { products: preview.products.map((p) => `${p.name} (${p.orders})`).join(', ') })}</p>
          )}
          {preview.groups.length > 0 && (
            <p>{t('import.groups', { groups: preview.groups.map((g) => `${g.name} (${g.orders})`).join(', ') })}</p>
          )}
          {preview.problems.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <p className="font-bold">{t('import.problems', { count: preview.problems.length })}</p>
              <ul className="mt-1 max-h-40 overflow-y-auto">
                {preview.problems.map((p) => (
                  <li key={p.line}>
                    {t('import.line', { line: p.line })}: {p.name} · {t(`import.reason.${p.reason}`)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={busy || preview.orders + preview.updated === 0 || !product.trim()}
              onClick={() => send(content, true)}
            >
              {t('import.apply', { count: preview.orders + preview.updated })}
            </Button>
            <Button onClick={() => setPreview(null)}>{t('common.cancel')}</Button>
          </div>
        </div>
      )}
    </section>
  );
}
