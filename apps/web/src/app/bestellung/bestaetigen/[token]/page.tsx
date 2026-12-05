import Link from 'next/link';
import { getI18n } from '@/lib/i18n';
import { ConfirmOrder } from './ConfirmOrder';

export const metadata = { robots: { index: false } };

/** The link from the confirmation mail. Confirming needs a click (mail scanners open links on their own). */
export default async function ConfirmPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { locale, t } = await getI18n();
  return (
    <section className="mx-auto max-w-lg space-y-5 py-8 sm:py-14">
      <Link
        href="/"
        className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-semibold text-stone-500 transition-colors hover:text-brand"
      >
        <span aria-hidden="true">←</span>
        <span>{t('ui.backHome')}</span>
      </Link>
      <div className="bezel-shell">
        <div className="bezel-core space-y-6 p-6 text-center sm:p-10">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand/10 text-brand">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <h1 className="text-3xl font-semibold tracking-[-0.02em] text-stone-950">{t('order.confirm.title')}</h1>
          <ConfirmOrder locale={locale} token={token} />
        </div>
      </div>
    </section>
  );
}
