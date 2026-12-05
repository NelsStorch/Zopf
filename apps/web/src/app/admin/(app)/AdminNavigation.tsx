'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Brand, Locale, SessionUser } from '@zopf/shared';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { LogoutButton } from './LogoutButton';

interface NavProps {
  user: SessionUser;
  brand: Brand;
  locale: Locale;
  labels: {
    overview: string;
    campaigns: string;
    users: string;
    audit: string;
    settings: string;
    logout: string;
    switchLang: string;
  };
}

export function AdminNavigation({ user, brand, locale, labels }: NavProps) {
  const pathname = usePathname();
  const isEn = locale === 'en';

  const navItems = [
    { href: '/admin', label: labels.overview, exact: true },
    { href: '/admin/aktionen', label: labels.campaigns, exact: false },
    { href: '/admin/benutzer', label: labels.users, exact: false },
    { href: '/admin/einstellungen', label: labels.settings, exact: false },
    { href: '/admin/protokoll', label: labels.audit, exact: false },
  ];

  const isActive = (item: (typeof navItems)[0]) => {
    if (item.exact) return pathname === item.href;
    return pathname.startsWith(item.href);
  };

  const initials = (user.displayName || user.username)
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs sm:px-5 sm:py-3.5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Brand + Primary Navigation */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <Link href="/admin" className="group flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-stone-200 bg-white p-1 shadow-2xs transition-transform group-hover:scale-105">
              <img src="/brand/logo" alt={brand.orgName} className="h-full w-full object-contain" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-extrabold tracking-tight text-stone-950">{brand.appName}</span>
                <span className="rounded-md bg-brand/10 px-1.5 py-0.5 text-[10px] font-bold text-brand">OK</span>
              </div>
              <span className="block text-[11px] font-medium text-stone-500">{brand.orgName}</span>
            </div>
          </Link>

          <div className="hidden h-5 w-px bg-stone-200 lg:block" />

          <nav aria-label="Admin" className="flex flex-wrap items-center gap-1">
            {navItems.map((item) => {
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                    active ? 'bg-brand text-on-brand shadow-2xs' : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Shop Preview, Language, User & Logout */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5 lg:justify-end lg:border-t-0 lg:pt-0">
          <div className="flex items-center gap-2">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-stone-200/95 bg-stone-50 px-3.5 py-1.5 text-xs font-semibold text-stone-700 transition-colors hover:border-stone-300 hover:bg-stone-100 hover:text-stone-950"
            >
              <span>{isEn ? 'Public Shop' : 'Zum Shop'}</span>
              <span aria-hidden="true" className="text-[11px]">
                ↗
              </span>
            </a>
            <LanguageSwitch locale={locale} label={labels.switchLang} />
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-full border border-stone-200/90 bg-white py-1 pl-1.5 pr-3">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-brand/10 text-[10px] font-extrabold text-brand">
                {initials}
              </div>
              <span className="text-xs font-semibold text-stone-800">{user.displayName || user.username}</span>
            </div>
            <LogoutButton label={labels.logout} />
          </div>
        </div>
      </div>
    </header>
  );
}
