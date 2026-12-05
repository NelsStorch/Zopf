'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Brand, Locale } from '@zopf/shared';

interface SiteFooterProps {
  brand: Brand;
  locale: Locale;
  labels: {
    privacy: string;
    imprint: string;
    contact: string;
    admin: string;
    order: string;
    lostLink: string;
    home: string;
    sectionCampaign: string;
    sectionLegal: string;
    sectionAdmin: string;
    projectLink: string;
    privacyBadge: string;
    openSource: string;
  };
}

export function SiteFooter({ brand, locale, labels }: SiteFooterProps) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith('/admin');
  const isEn = locale === 'en';

  if (isAdmin) {
    return (
      <footer className="mt-auto border-t border-stone-200/80 bg-white/80 py-6 text-xs text-stone-500">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
            <span className="font-bold text-stone-800">{brand.appName}</span>
            <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600">OK-Bereich</span>
            <span>
              © {new Date().getFullYear()} {brand.orgName}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-stone-500">
            <span>{labels.privacyBadge}</span>
            <a href="/" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand hover:underline">
              {isEn ? 'Public shop (new tab) ↗' : 'Zum öffentlichen Shop (neuer Tab) ↗'}
            </a>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="mt-auto border-t border-stone-200/85 bg-stone-100/65 pb-28 pt-14 sm:pb-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-12">
          {/* Brand & cause */}
          <div className="space-y-4 md:col-span-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white p-1.5 shadow-2xs">
                <img src="/brand/logo" alt={brand.orgName} loading="lazy" className="h-full w-full object-contain" />
              </div>
              <div>
                <span className="font-display block text-base font-semibold tracking-tight text-stone-950">{brand.appName}</span>
                <span className="block text-xs font-medium text-stone-500">{brand.orgName}</span>
              </div>
            </div>
            {brand.causeText && <p className="max-w-sm text-sm leading-relaxed text-stone-600">{brand.causeText}</p>}
            {brand.postalAddress && <p className="text-xs font-medium text-stone-500">{brand.postalAddress}</p>}
          </div>

          {/* Links */}
          <div className="grid grid-cols-2 gap-8 text-sm sm:grid-cols-3 md:col-span-7">
            <div className="space-y-3">
              <span className="block text-xs font-semibold text-stone-900">{labels.sectionCampaign}</span>
              <ul className="space-y-2 text-stone-600">
                <li>
                  <Link href="/" className="inline-block py-0.5 transition-colors hover:text-brand">
                    {labels.home}
                  </Link>
                </li>
                <li>
                  <Link href="/bestellen" className="inline-block py-0.5 font-semibold text-stone-900 transition-colors hover:text-brand">
                    {labels.order}
                  </Link>
                </li>
                <li>
                  <Link href="/bestellung" className="inline-block py-0.5 transition-colors hover:text-brand">
                    {labels.lostLink}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <span className="block text-xs font-semibold text-stone-900">{labels.sectionLegal}</span>
              <ul className="space-y-2 text-stone-600">
                <li>
                  <Link href="/datenschutz" className="inline-block py-0.5 transition-colors hover:text-brand">
                    {labels.privacy}
                  </Link>
                </li>
                {brand.imprintUrl && (
                  <li>
                    <a
                      href={brand.imprintUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block py-0.5 transition-colors hover:text-brand"
                    >
                      {labels.imprint}
                    </a>
                  </li>
                )}
                {brand.contactEmail && (
                  <li>
                    <a href={`mailto:${brand.contactEmail}`} className="inline-block py-0.5 transition-colors hover:text-brand">
                      {labels.contact}
                    </a>
                  </li>
                )}
                {brand.causeUrl && (
                  <li>
                    <a
                      href={brand.causeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block py-0.5 transition-colors hover:text-brand"
                    >
                      {brand.causeTitle || labels.projectLink} ↗
                    </a>
                  </li>
                )}
              </ul>
            </div>

            <div className="col-span-2 space-y-3 sm:col-span-1">
              <span className="block text-xs font-semibold text-stone-900">{labels.sectionAdmin}</span>
              <div>
                <Link
                  href="/admin"
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-stone-300/90 bg-white px-4 py-1.5 text-xs font-semibold text-stone-700 shadow-2xs transition-colors hover:border-brand/40 hover:text-brand"
                >
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <rect x="3" y="7" width="10" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <span>{labels.admin}</span>
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-stone-200/90 pt-6 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} {brand.orgName} · {labels.openSource}
          </span>
          <span>{labels.privacyBadge}</span>
        </div>
      </div>
    </footer>
  );
}
