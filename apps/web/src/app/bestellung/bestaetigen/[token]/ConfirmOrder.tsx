'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { translator, type Locale } from '@zopf/shared';
import { api, errorMessage } from '@/lib/client';

export function ConfirmOrder({ locale, token }: { locale: Locale; token: string }) {
  const t = translator(locale);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    const result = await api<{ status: 'confirmed' | 'already'; accessToken?: string }>('/api/v1/public/orders/confirm', 'POST', {
      token,
    });
    if (result.ok && result.data?.accessToken) {
      router.replace(`/bestellung/${result.data.accessToken}?neu=1`);
      return;
    }
    setBusy(false);
    setMessage(result.ok ? t('order.confirm.already') : errorMessage(locale, result));
  }

  if (message) {
    return (
      <p role="status" className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm leading-relaxed text-stone-700">
        {message}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <p className="text-base leading-relaxed text-stone-600">{t('order.confirm.text')}</p>
      <button
        type="button"
        onClick={confirm}
        disabled={busy}
        className="group inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-3 rounded-full bg-brand py-2 pl-7 pr-2 text-base font-bold text-on-brand shadow-sm transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
      >
        <span>{busy ? t('common.loading') : t('order.confirm.button')}</span>
        <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/18">
          →
        </span>
      </button>
    </div>
  );
}
