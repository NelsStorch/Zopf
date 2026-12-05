'use client';

import { useState } from 'react';
import { formatDate, translator, type Locale } from '@zopf/shared';

function buildIcsContent({
  title,
  deliveryDate,
  deliveryTimeText,
  description,
  location,
}: {
  title: string;
  deliveryDate: string;
  deliveryTimeText?: string | null;
  description: string;
  location?: string;
}): string {
  const ymd = deliveryDate.slice(0, 10).replace(/-/g, '');
  const nowStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const details = deliveryTimeText ? `${description}\n${deliveryTimeText}` : description;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zopfaktion//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:zopf-${ymd}-${nowStamp}@zopfaktion`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART;TZID=Europe/Zurich:${ymd}T073000`,
    `DTEND;TZID=Europe/Zurich:${ymd}T100000`,
    `SUMMARY:${esc(title)}`,
    `DESCRIPTION:${esc(details)}`,
    ...(location ? [`LOCATION:${esc(location)}`] : []),
    'BEGIN:VALARM',
    'TRIGGER:-PT12H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function OrderShareActions({
  locale,
  campaignName,
  deliveryDate,
  deliveryTimeText,
  orderNumber,
  addressText,
  orgName,
}: {
  locale: Locale;
  campaignName: string;
  deliveryDate: string;
  deliveryTimeText?: string | null;
  orderNumber?: string | null;
  addressText?: string;
  orgName?: string;
}) {
  const t = translator(locale);
  const [copied, setCopied] = useState(false);

  const formattedDate = formatDate(deliveryDate, locale);

  function downloadIcs() {
    const title = t('share.icsTitle', { campaign: campaignName });
    const desc = [t('share.icsDesc', { campaign: campaignName }), orderNumber ? `${t('summary.number')}: ${orderNumber}` : '']
      .filter(Boolean)
      .join('\n');

    const ics = buildIcsContent({
      title,
      deliveryDate,
      deliveryTimeText,
      description: desc,
      location: addressText,
    });

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zopflieferung-${deliveryDate.slice(0, 10)}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function getShareUrl(): string {
    if (typeof window === 'undefined') return '';
    return window.location.origin;
  }

  function shareWhatsApp() {
    const url = getShareUrl();
    const text = t('share.whatsappText', {
      date: formattedDate,
      org: orgName || campaignName,
      url,
    });
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  }

  async function copyLink() {
    const url = getShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-stone-200/90 bg-stone-100/75 p-5 sm:p-6">
      <div>
        <h3 className="text-sm font-bold text-stone-950">{t('share.title')}</h3>
        <p className="mt-1 text-xs leading-relaxed text-stone-600">{t('share.subtitle')}</p>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={downloadIcs}
          className="touch-manipulation inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-800 shadow-2xs transition-all hover:border-brand hover:text-brand active:scale-[0.98]"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          <span>{t('share.icsButton')}</span>
        </button>

        <button
          type="button"
          onClick={shareWhatsApp}
          className="touch-manipulation inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-[#1F8B4C] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
          </svg>
          <span>{t('share.whatsappButton')}</span>
        </button>

        <button
          type="button"
          onClick={copyLink}
          className="touch-manipulation inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-700 shadow-2xs transition-all hover:bg-stone-50 active:scale-[0.98]"
        >
          <span aria-hidden="true">{copied ? '✓' : '↗'}</span>
          <span>{copied ? t('share.copiedButton') : t('share.copyButton')}</span>
        </button>
      </div>
    </div>
  );
}
