import Link from 'next/link';
import { getI18n } from '@/lib/i18n';
import { LostLink } from './LostLink';

export const metadata = { robots: { index: false } };

export default async function LostLinkPage() {
  const { locale, t } = await getI18n();
  return (
    <section className="mx-auto max-w-md space-y-5 py-8 sm:py-14">
      <Link
        href="/"
        className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-stone-500 transition-colors hover:text-brand"
      >
        <span aria-hidden="true">←</span>
        <span>{t('ui.backHome')}</span>
      </Link>
      <div className="bezel-shell">
        <div className="bezel-core space-y-5 p-6 sm:p-8">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">{t('order.lost.title')}</h1>
            <p className="text-sm leading-relaxed text-stone-600">{t('order.lost.text')}</p>
          </div>
          <LostLink locale={locale} />
        </div>
      </div>
    </section>
  );
}
