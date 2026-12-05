'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import type { Brand, Locale } from '@zopf/shared';

interface SiteHeaderProps {
  brand: Brand;
  locale: Locale;
  labels: {
    switchLang: string;
    order: string;
    lostLink: string;
    offer: string;
    cause: string;
    faq: string;
    navMain: string;
    navMobile: string;
    navToggle: string;
  };
}

export function SiteHeader({ brand, locale, labels }: SiteHeaderProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = pathname?.startsWith('/admin');
  const isOrderPage = pathname === '/bestellen';
  const isHome = pathname === '/';

  if (isAdmin) {
    if (pathname === '/admin/login') {
      return (
        <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-white/95 px-4 py-2.5 glass-pill">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-stone-600 hover:text-stone-950">
              <span aria-hidden="true">←</span>
              <span>{brand.appName}</span>
            </Link>
            <LanguageSwitch locale={locale} label={labels.switchLang} />
          </div>
        </header>
      );
    }
    // Authenticated /admin/* routes render the unified AdminNavigation bar in AdminLayout
    return null;
  }

  const navItems = [
    { href: isHome ? '#angebot' : '/#angebot', label: labels.offer, active: false },
    { href: isHome ? '#projekt' : '/#projekt', label: labels.cause, active: false },
    { href: isHome ? '#faq' : '/#faq', label: labels.faq, active: false },
    { href: '/bestellung', label: labels.lostLink, active: pathname?.startsWith('/bestellung') ?? false, muted: true },
  ];

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl rounded-full border border-stone-200/85 bg-white/88 px-3.5 py-2 shadow-[0_12px_32px_-16px_rgba(28,25,23,0.14)] ring-1 ring-white/60 glass-pill sm:px-4">
        <div className="flex min-h-[48px] items-center justify-between gap-3">
          {/* Brand identity */}
          <Link href="/" onClick={() => setMenuOpen(false)} className="group flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-stone-200/90 bg-white p-1.5 shadow-2xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 sm:h-10 sm:w-10">
              <img src="/brand/logo" alt={brand.orgName} className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0 leading-tight">
              <span className="font-display block truncate text-base font-semibold tracking-tight text-stone-950 sm:text-lg">
                {brand.appName}
              </span>
              <span className="block truncate text-[11px] font-medium text-stone-500">{brand.orgName}</span>
            </div>
          </Link>

          {/* Single-line desktop navigation */}
          <nav aria-label={labels.navMain} className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? 'page' : undefined}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors duration-200 ${
                  item.active
                    ? 'bg-stone-100 font-semibold text-stone-950'
                    : item.muted
                      ? 'text-stone-500 hover:bg-stone-100/80 hover:text-stone-900'
                      : 'text-stone-700 hover:bg-stone-100/80 hover:text-stone-950'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Right actions */}
          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitch locale={locale} label={labels.switchLang} />
            {!isOrderPage && (
              <Link
                href="/bestellen"
                className="group inline-flex min-h-[40px] items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-brand py-1.5 pl-4 pr-1.5 text-xs font-bold text-on-brand shadow-xs transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:brightness-110 active:scale-[0.98] sm:pl-5 sm:text-sm"
              >
                <span>{labels.order}</span>
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/18 text-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:scale-105"
                >
                  →
                </span>
              </Link>
            )}
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-label={labels.navToggle}
              onClick={() => setMenuOpen((o) => !o)}
              className="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-stone-200 bg-white text-stone-800 transition-colors hover:bg-stone-100 lg:hidden"
            >
              <span className="relative block h-3.5 w-4" aria-hidden="true">
                <span
                  className={`absolute left-0 h-[1.75px] w-4 rounded-full bg-current transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    menuOpen ? 'top-[6px] rotate-45' : 'top-0'
                  }`}
                />
                <span
                  className={`absolute left-0 top-[6px] h-[1.75px] w-4 rounded-full bg-current transition-opacity duration-200 ${
                    menuOpen ? 'opacity-0' : 'opacity-100'
                  }`}
                />
                <span
                  className={`absolute left-0 h-[1.75px] w-4 rounded-full bg-current transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    menuOpen ? 'top-[6px] -rotate-45' : 'top-[12px]'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile detached card menu */}
      {menuOpen && (
        <nav
          aria-label={labels.navMobile}
          className="mx-auto mt-2 max-w-6xl overflow-hidden rounded-2xl border border-stone-200/90 bg-white/96 p-3 shadow-[0_20px_40px_-16px_rgba(28,25,23,0.18)] glass-pill lg:hidden"
        >
          <ul className="flex flex-col gap-1">
            {navItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-[44px] items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100"
                >
                  <span>{item.label}</span>
                  <span aria-hidden="true" className="text-stone-400">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
