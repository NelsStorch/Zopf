'use client';

import { useState } from 'react';
import { translator, type Locale, type Planning, type PlanningRoute } from '@zopf/shared';
import { api, type ApiResult } from '@/lib/client';
import { Button } from './ui';

/** Hand a route to its delivery team: generate QR route sheet + secret mobile link, rotate, or withdraw. */
export function RouteHandover({
  locale,
  route,
  busy,
  run,
}: {
  locale: Locale;
  route: PlanningRoute;
  busy: boolean;
  run: (call: Promise<ApiResult<Planning>>) => Promise<boolean>;
}) {
  const t = translator(locale);
  const isEn = locale === 'en';
  const [copied, setCopied] = useState(false);

  if (!route.link) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-stone-200/90 bg-stone-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <span className="block text-xs font-bold text-stone-900">{isEn ? 'Handover to delivery team' : 'Übergabe ans Lieferteam'}</span>
          <p className="text-xs text-stone-500">{t('route.notReleased')}</p>
        </div>
        <Button
          variant="primary"
          disabled={busy || route.stops === 0}
          onClick={() => run(api(`/api/v1/admin/routes/${route.id}/release`, 'POST'))}
          className="shrink-0"
        >
          {t('route.release')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-emerald-200/90 bg-emerald-50/55 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-600" />
          <span>{t('planning.released')}</span>
        </span>
        <a
          href={route.link}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand"
        >
          {isEn ? 'Open mobile delivery view ↗' : 'Lieferansicht öffnen ↗'}
        </a>
      </div>

      <div className="flex flex-wrap gap-2">
        <a
          href={`/api/v1/admin/routes/${route.id}/sheet.pdf`}
          target="_blank"
          rel="noopener"
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-on-brand shadow-xs transition-all hover:brightness-110"
        >
          <span>{t('route.sheet')}</span>
        </a>
        <Button
          onClick={async () => {
            await navigator.clipboard.writeText(route.link ?? '');
            setCopied(true);
            setTimeout(() => setCopied(false), 2200);
          }}
        >
          {copied ? `✓ ${t('route.copied')}` : t('route.copyLink')}
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => window.confirm(t('route.newLinkConfirm')) && run(api(`/api/v1/admin/routes/${route.id}/release`, 'POST'))}
        >
          {t('route.newLink')}
        </Button>
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => window.confirm(t('route.withdrawConfirm')) && run(api(`/api/v1/admin/routes/${route.id}/withdraw`, 'POST'))}
        >
          {t('route.withdraw')}
        </Button>
      </div>
    </div>
  );
}
