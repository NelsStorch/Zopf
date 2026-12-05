'use client';

import { type FormEvent, useState } from 'react';
import { translator, type Locale } from '@zopf/shared';
import { api, errorMessage } from '@/lib/client';

export function LostLink({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const [state, setState] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const result = await api('/api/v1/public/orders/resend-link', 'POST', {
      email: new FormData(event.currentTarget).get('email'),
      locale,
    });
    setBusy(false);
    setState(result.ok ? { kind: 'ok', text: t('order.lost.sent') } : { kind: 'error', text: errorMessage(locale, result) });
  }

  if (state?.kind === 'ok') {
    return (
      <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm font-medium text-emerald-950">
        ✓ {state.text}
      </p>
    );
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="lost-email" className="block text-xs font-semibold text-stone-800">
          {t('order.contact.email')} *
        </label>
        <input
          id="lost-email"
          name="email"
          type="email"
          inputMode="email"
          required
          autoComplete="email"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="name@example.ch"
          className="min-h-[48px] w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-950 placeholder:text-stone-400 shadow-2xs transition-colors focus:border-brand focus:outline-hidden focus:ring-2 focus:ring-brand/15 sm:text-sm"
        />
      </div>
      {state && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
          {state.text}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="touch-manipulation min-h-[48px] w-full cursor-pointer rounded-full bg-brand px-5 py-3 text-sm font-bold text-on-brand shadow-xs transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
      >
        {busy ? t('common.loading') : t('order.lost.submit')}
      </button>
    </form>
  );
}
