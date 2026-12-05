import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import type { SessionUser } from '@zopf/shared';
import { serverApi } from '@/lib/api';
import { getDynamicBrand } from '@/lib/brand';
import { getI18n } from '@/lib/i18n';
import { AdminNavigation } from './AdminNavigation';
import { PasswordForm } from './PasswordForm';

export const metadata = { title: 'Admin · OK-Cockpit', robots: { index: false } };

/** Every admin page needs a session; a due password change comes before anything else. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const [{ status, data: user }, brand, { locale, t }] = await Promise.all([
    serverApi<SessionUser>('/api/v1/auth/me'),
    getDynamicBrand(),
    getI18n(),
  ]);
  if (status === 401 || !user) redirect('/admin/login');

  return (
    <div data-admin="" className="space-y-6">
      <AdminNavigation
        user={user}
        brand={brand}
        locale={locale}
        labels={{
          overview: t('admin.nav.overview'),
          campaigns: t('admin.nav.campaigns'),
          users: t('admin.nav.users'),
          audit: t('admin.nav.audit'),
          settings: t('admin.nav.settings'),
          logout: t('admin.logout'),
          switchLang: t('lang.switch'),
        }}
      />

      {user.mustChangePassword ? (
        <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-brand-2/30 bg-white p-6 shadow-xs">
          <h1 className="text-lg font-bold text-stone-950">{t('admin.password.title')}</h1>
          <p className="text-xs leading-relaxed text-stone-600">{t('admin.password.required')}</p>
          <PasswordForm locale={locale} />
        </div>
      ) : (
        <div>{children}</div>
      )}
    </div>
  );
}
