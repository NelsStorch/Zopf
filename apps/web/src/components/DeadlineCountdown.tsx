'use client';

import { useEffect, useState } from 'react';
import { translator, type Locale } from '@zopf/shared';

function formatRemaining(ms: number, locale: Locale): string | null {
  if (ms <= 0) return null;
  const t = translator(locale);
  const totalMinutes = Math.floor(ms / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days >= 2) return t('countdown.days', { days, hours });
  if (days === 1) return t('countdown.lastDay', { hours });
  if (hours >= 1) return t('countdown.hours', { hours, minutes });
  return t('countdown.minutes', { minutes: Math.max(1, minutes) });
}

export function DeadlineCountdown({ deadlineIso, locale }: { deadlineIso: string; locale: Locale }) {
  const t = translator(locale);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  if (now === null) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-stone-200/90 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 shadow-2xs">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-600" />
        <span>{t('countdown.open')}</span>
      </span>
    );
  }

  const diff = new Date(deadlineIso).getTime() - now;
  const label = formatRemaining(diff, locale);
  if (!label) return null;

  const urgent = diff < 24 * 60 * 60 * 1000;

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold tabular-nums shadow-2xs ${
        urgent ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-stone-200/90 bg-white text-stone-800'
      }`}
    >
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${urgent ? 'animate-pulse bg-amber-600' : 'bg-emerald-600'}`} />
      <span>{label}</span>
    </span>
  );
}
