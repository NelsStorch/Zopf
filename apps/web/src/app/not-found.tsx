import Link from 'next/link';
import { getI18n } from '@/lib/i18n';

export default async function NotFound() {
  const { t } = await getI18n();

  return (
    <section className="mx-auto max-w-xl py-12 sm:py-20">
      <div className="bezel-shell">
        <div className="bezel-core space-y-6 p-6 sm:p-10">
          <span className="inline-block rounded-full border border-stone-200 bg-stone-100 px-3 py-1 text-xs font-bold tabular-nums text-stone-600">
            404
          </span>
          <div className="space-y-2.5">
            <h1 className="text-3xl font-semibold tracking-[-0.02em] text-stone-950 sm:text-4xl">{t('notfound.title')}</h1>
            <p className="text-sm leading-relaxed text-stone-600 sm:text-base">{t('notfound.text')}</p>
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              href="/"
              className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-brand px-6 py-2.5 text-sm font-bold text-on-brand shadow-xs transition-all hover:brightness-110"
            >
              {t('ui.backHome')}
            </Link>
            <Link
              href="/bestellung"
              className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-stone-800 transition-colors hover:border-stone-400 hover:bg-stone-50"
            >
              {t('order.lost.link')}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
