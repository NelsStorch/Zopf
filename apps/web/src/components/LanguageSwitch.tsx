'use client';

import { useRouter } from 'next/navigation';
import { LOCALE_COOKIE, type Locale } from '@zopf/shared';

/** Switches between German and English; the choice is kept in a cookie for a year. */
export function LanguageSwitch({ locale, label }: { locale: Locale; label: string }) {
  const router = useRouter();
  const next: Locale = locale === 'de' ? 'en' : 'de';
  return (
    <button
      type="button"
      className="inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-full border border-stone-200/95 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 transition-colors hover:border-stone-300 hover:bg-stone-50 hover:text-stone-950"
      lang={next}
      onClick={() => {
        // biome-ignore lint/suspicious/noDocumentCookie: a plain preference cookie, no Cookie Store API needed
        document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
    >
      {label}
    </button>
  );
}
