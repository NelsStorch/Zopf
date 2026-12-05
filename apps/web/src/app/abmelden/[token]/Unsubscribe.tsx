'use client';

import { useState } from 'react';
import { translator, type Locale } from '@zopf/shared';
import { api, errorMessage } from '@/lib/client';

export function Unsubscribe({ locale, token }: { locale: Locale; token: string }) {
  const t = translator(locale);
  const [state, setState] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (state?.kind === 'ok') {
    return (
      <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-950">
        ✓ {state.text}
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-base leading-relaxed text-stone-600">{t('unsubscribe.text')}</p>
      <button
        type="button"
        disabled={busy}
        className="min-h-[48px] cursor-pointer rounded-full bg-brand px-7 py-3 text-sm font-bold text-on-brand shadow-xs transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
        onClick={async () => {
          setBusy(true);
          const result = await api('/api/v1/public/reminders/unsubscribe', 'POST', { token });
          setBusy(false);
          setState(result.ok ? { kind: 'ok', text: t('unsubscribe.done') } : { kind: 'error', text: errorMessage(locale, result) });
        }}
      >
        {busy ? t('common.loading') : t('unsubscribe.button')}
      </button>
      {state && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
          {state.text}
        </p>
      )}
    </div>
  );
}
