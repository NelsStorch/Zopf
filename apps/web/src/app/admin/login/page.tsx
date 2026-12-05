import { redirect } from 'next/navigation';
import type { SessionUser } from '@zopf/shared';
import { serverApi } from '@/lib/api';
import { getDynamicBrand } from '@/lib/brand';
import { getI18n } from '@/lib/i18n';
import { LoginForm } from './LoginForm';

export const metadata = { robots: { index: false } };

export default async function LoginPage() {
  const { status } = await serverApi<SessionUser>('/api/v1/auth/me');
  if (status === 200 || status === 403) redirect('/admin');
  const [{ t }, brand] = await Promise.all([getI18n(), getDynamicBrand()]);

  return (
    <section data-admin="" className="mx-auto max-w-md py-12 sm:py-20">
      <div className="bezel-shell">
        <div className="bezel-core p-6 sm:p-8">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-stone-200/90 bg-stone-50 p-1.5 shadow-2xs">
              <img src="/brand/logo" alt={brand.orgName} className="h-full w-full object-contain" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-stone-950">{t('admin.login.title')}</h1>
            <p className="mt-1 text-xs text-stone-500">OK-Cockpit · {brand.orgName}</p>
          </div>

          <LoginForm
            labels={{
              username: t('admin.login.username'),
              password: t('admin.login.password'),
              remember: t('admin.login.remember'),
              submit: t('admin.login.submit'),
              failed: t('admin.login.failed'),
              locked: t('admin.login.locked'),
              error: t('common.error'),
            }}
          />
        </div>
      </div>
    </section>
  );
}
