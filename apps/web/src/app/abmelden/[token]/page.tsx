import Link from 'next/link';
import { getI18n } from '@/lib/i18n';
import { Unsubscribe } from './Unsubscribe';

export const metadata = { robots: { index: false }, referrer: 'no-referrer' as const };

/** Unsubscribe link from the reminder mail. Needs a click (mail scanners open links on their own). */
export default async function UnsubscribePage({ params }: { params: Promise<{ token: string }> }) {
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
        <div className="bezel-core space-y-5 p-6 text-center sm:p-10">
          <h1 className="text-3xl font-semibold tracking-[-0.02em] text-stone-950">{t('unsubscribe.title')}</h1>
          <Unsubscribe locale={locale} token={token} />
        </div>
      </div>
    </section>
  );
}
