import Link from 'next/link';
import { formatDate, type PublicCampaign } from '@zopf/shared';
import { serverApi } from '@/lib/api';
import { getDynamicBrand } from '@/lib/brand';
import { getI18n } from '@/lib/i18n';
import { DeadlineCountdown } from '@/components/DeadlineCountdown';
import { HomeProductMenu } from '@/components/HomeProductMenu';

/** HTML rendered and sanitised by the backend from the campaign's Markdown. */
function RenderedMarkdown({ html }: { html: string }) {
  return (
    <div
      className="prose max-w-[65ch] space-y-3 text-sm leading-relaxed text-stone-700 sm:text-base [&_a]:font-semibold [&_a]:text-brand [&_a]:underline [&_a]:underline-offset-4 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: produced by markdown-it with raw HTML disabled
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export default async function HomePage() {
  const brand = await getDynamicBrand();
  const { locale, t } = await getI18n();
  const { data } = await serverApi<{ campaign: PublicCampaign | null }>(`/api/v1/public/campaign?locale=${locale}`);
  const campaign = data?.campaign ?? null;

  if (!campaign) {
    return (
      <section className="mx-auto max-w-5xl py-10 sm:py-16">
        <div className="grid items-center gap-10 md:grid-cols-2 lg:gap-14">
          <div className="space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-stone-200/90 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 shadow-2xs">
              <img src="/brand/logo" alt="" className="h-4 w-4 object-contain" />
              <span>{brand.orgName}</span>
            </span>
            <h1 className="text-4xl font-semibold tracking-[-0.025em] text-stone-950 sm:text-5xl">{t('home.noCampaign.title')}</h1>
            <p className="max-w-[48ch] text-base leading-relaxed text-stone-600">{t('home.noCampaign.text', { appName: brand.appName })}</p>
          </div>
          <div className="bezel-shell">
            <div className="bezel-core overflow-hidden">
              <img
                src="/images/zopf-hero.jpg"
                alt={t('hero.imageAlt')}
                width={1408}
                height={768}
                fetchPriority="high"
                decoding="async"
                className="aspect-[16/10] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>
    );
  }

  const open = campaign.status === 'OPEN' && new Date(campaign.orderDeadline) > new Date();
  const formattedDelivery = formatDate(campaign.deliveryDate, locale);
  const formattedDeadline = new Date(campaign.orderDeadline).toLocaleString(locale === 'de' ? 'de-CH' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Zurich',
  });
  const causeTitle = brand.causeTitle || t('home.causeTitle');
  const orderedPieces = campaign.stats?.orderedPieces ?? 0;
  const confirmedOrders = campaign.stats?.confirmedOrders ?? 0;
  const hasSocialProof = orderedPieces >= 5 && confirmedOrders >= 3;

  const faqs = [
    {
      q: t('faq.q1'),
      a: campaign.deliveryTimeText
        ? t('faq.a1WithTime', { date: formattedDelivery, time: campaign.deliveryTimeText })
        : t('faq.a1Default', { date: formattedDelivery }),
    },
    {
      q: t('faq.q2'),
      a: t('faq.a2'),
    },
    {
      q: t('faq.q3'),
      a: campaign.qrInvoiceAvailable ? t('faq.a3Qr') : t('faq.a3Door'),
    },
    {
      q: t('faq.q4'),
      a: t('faq.a4', { deadline: formattedDeadline }),
    },
  ];

  return (
    <div className="space-y-20 pb-12 sm:space-y-28">
      {/* 1. ASYMMETRIC SPLIT HERO (Max 4 text elements: status, H1, value prop, CTAs) */}
      <section className="grid items-center gap-10 pt-2 lg:grid-cols-12 lg:gap-12">
        <div className="reveal-up space-y-6 lg:col-span-6">
          <div>
            {open ? (
              <DeadlineCountdown deadlineIso={campaign.orderDeadline} locale={locale} />
            ) : (
              <span className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-stone-100 px-3.5 py-1.5 text-xs font-semibold text-stone-700">
                {t('home.closed')}
              </span>
            )}
          </div>

          <div className="space-y-4">
            <h1 className="text-4xl font-semibold leading-[1.06] tracking-[-0.025em] text-stone-950 sm:text-5xl lg:text-[3.35rem]">
              {campaign.name}
            </h1>

            <p className="max-w-[50ch] text-base leading-relaxed text-stone-600 sm:text-lg">
              {t('hero.lead', {
                date: formattedDelivery,
                time: campaign.deliveryTimeText ? ` (${campaign.deliveryTimeText})` : '',
                cause: causeTitle,
              })}
            </p>
          </div>

          {open && campaign.products.length > 0 && (
            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
              <Link
                href="/bestellen"
                className="group inline-flex min-h-[54px] items-center justify-center gap-3 whitespace-nowrap rounded-full bg-brand py-2 pl-7 pr-2 text-base font-bold text-on-brand shadow-[0_12px_28px_-10px_rgba(28,25,23,0.3)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:brightness-110 active:scale-[0.98]"
              >
                <span>{t('home.order')}</span>
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/18 text-base transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:scale-105"
                >
                  →
                </span>
              </Link>
              <a
                href="#angebot"
                className="inline-flex min-h-[54px] items-center justify-center whitespace-nowrap rounded-full border border-stone-300/90 bg-white px-6 py-3.5 text-sm font-semibold text-stone-800 shadow-2xs transition-colors hover:border-stone-400 hover:bg-stone-50"
              >
                {t('ui.nav.offer')} ↓
              </a>
            </div>
          )}
        </div>

        {/* Right: Double-Bezel sunlit photography frame */}
        <div className="reveal-up reveal-delay-1 lg:col-span-6">
          <figure className="bezel-shell">
            <div className="bezel-core overflow-hidden">
              <img
                src="/images/zopf-hero.jpg"
                alt={t('hero.imageAlt')}
                width={1408}
                height={768}
                fetchPriority="high"
                decoding="async"
                className="aspect-[16/10] w-full object-cover"
              />
              <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 bg-white px-5 py-3.5 text-xs">
                <span className="font-semibold text-stone-800">
                  {t('hero.deliveryLabel')}: {formattedDelivery}
                  {campaign.deliveryTimeText ? ` · ${campaign.deliveryTimeText}` : ''}
                </span>
                <span className="font-bold text-brand">{t('hero.causeBadge', { cause: causeTitle })}</span>
              </figcaption>
            </div>
          </figure>
        </div>
      </section>

      {/* 2. ASYMMETRIC BENTO TRUST & LOGISTICS STRIP */}
      <section aria-label={t('trust.aria')} className="reveal-up reveal-delay-2 grid gap-4 lg:grid-cols-12">
        {/* Cell 1 (Wide 5-col tinted anchor): Live Social Proof + Scannable Deadline & PLZ */}
        <div className="flex flex-col justify-between gap-5 rounded-3xl border border-stone-200/90 bg-stone-100/80 p-6 sm:p-7 lg:col-span-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-brand">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
              <span className="tabular-nums">
                {hasSocialProof ? t('hero.socialProof', { pieces: orderedPieces, orders: confirmedOrders }) : t('hero.freshPromise')}
              </span>
            </div>
            <h2 className="font-sans text-lg font-bold tracking-tight text-stone-950">{t('trust.fresh.title')}</h2>
            <p className="text-sm leading-relaxed text-stone-600">{t('trust.fresh.text')}</p>
          </div>

          <dl className="grid gap-3 border-t border-stone-200/90 pt-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="font-semibold text-stone-500">{t('hero.deadlineLabel')}</dt>
              <dd className="mt-0.5 font-bold tabular-nums text-stone-900">{formattedDeadline}</dd>
            </div>
            {campaign.zipCodes.length > 0 && (
              <div>
                <dt className="font-semibold text-stone-500">{t('hero.areaLabel')}</dt>
                <dd className="mt-0.5 font-bold tabular-nums text-stone-900">PLZ {campaign.zipCodes.join(', ')}</dd>
              </div>
            )}
          </dl>
        </div>

        {/* Cell 2 (4-col crisp white card): 100% Direct Impact */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-2xs sm:p-7 lg:col-span-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand/10 text-brand">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 21s-7-4.35-9.33-8.28A5.4 5.4 0 0 1 12 6.09a5.4 5.4 0 0 1 9.33 6.63C19 16.65 12 21 12 21Z" />
            </svg>
          </div>
          <div className="space-y-1.5">
            <h2 className="font-sans text-base font-bold tracking-tight text-stone-950">{t('trust.impact.title')}</h2>
            <p className="text-sm leading-relaxed text-stone-600">{t('trust.impact.text', { cause: causeTitle })}</p>
          </div>
        </div>

        {/* Cell 3 (3-col crisp white card): Frictionless 60-Second Checkout */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-2xs sm:p-7 lg:col-span-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-800">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <div className="space-y-1.5">
            <h2 className="font-sans text-base font-bold tracking-tight text-stone-950">{t('trust.easy.title')}</h2>
            <p className="text-sm leading-relaxed text-stone-600">
              {campaign.qrInvoiceAvailable ? t('trust.easy.textQr') : t('trust.easy.textDoor')}
            </p>
          </div>
        </div>
      </section>

      {/* 3. INTERACTIVE BAKERY MENU (#angebot) + HOW DELIVERY WORKS */}
      {campaign.products.length > 0 && (
        <section id="angebot" className="space-y-12">
          <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-4 lg:col-span-4 lg:sticky lg:top-28">
              <h2 className="text-3xl font-semibold tracking-[-0.02em] text-stone-950 sm:text-4xl">{t('menu.heading')}</h2>
              <p className="text-sm leading-relaxed text-stone-600 sm:text-base">{t('menu.subtitle', { cause: causeTitle })}</p>
              <p className="border-t border-stone-200/90 pt-3.5 text-xs leading-relaxed text-stone-500">{t('menu.ingredients')}</p>
            </div>

            <div className="lg:col-span-8">
              <HomeProductMenu products={campaign.products} locale={locale} open={open} causeTitle={causeTitle} />
            </div>
          </div>

          {/* Logical placement of the 3-step ordering & morning delivery process right under the bakery menu */}
          <div className="rounded-3xl border border-stone-200/85 bg-white p-6 shadow-2xs sm:p-8">
            <h3 className="text-sm font-bold text-stone-900">{t('cause.howHeading')}</h3>
            <ol className="mt-5 grid gap-6 sm:grid-cols-3 sm:gap-8">
              <li className="flex items-start gap-3.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-900 text-xs font-bold tabular-nums text-white">
                  1
                </span>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-stone-950">{t('cause.step1.title')}</h4>
                  <p className="text-xs leading-relaxed text-stone-600">{t('cause.step1.text')}</p>
                </div>
              </li>
              <li className="flex items-start gap-3.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-900 text-xs font-bold tabular-nums text-white">
                  2
                </span>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-stone-950">{t('cause.step2.title')}</h4>
                  <p className="text-xs leading-relaxed text-stone-600">{t('cause.step2.text')}</p>
                </div>
              </li>
              <li className="flex items-start gap-3.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-900 text-xs font-bold tabular-nums text-white">
                  3
                </span>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-stone-950">{t('cause.step3.title')}</h4>
                  <p className="text-xs leading-relaxed text-stone-600">{t('cause.step3.text')}</p>
                </div>
              </li>
            </ol>
          </div>
        </section>
      )}

      {/* 4. PURE CAUSE & IMPACT STORYTELLING (#projekt - 100% focused on the donation purpose) */}
      <section id="projekt" className="bezel-shell">
        <div className="bezel-core overflow-hidden p-6 sm:p-10 lg:p-12">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-stone-200/80 bg-stone-100">
                <img src="/brand/cause" alt={causeTitle} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
              </div>
            </div>

            <div className="space-y-6 lg:col-span-7">
              <div className="space-y-3">
                <span className="block text-xs font-bold uppercase tracking-[0.14em] text-brand">{t('home.purpose')}</span>
                <h2 className="text-3xl font-semibold tracking-[-0.02em] text-stone-950 sm:text-4xl">{causeTitle}</h2>
                <p className="max-w-[58ch] text-base leading-relaxed text-stone-600">
                  {brand.causeText ?? t('home.causeDefault', { orgName: brand.orgName })}
                </p>
                {campaign.purposeHtml && (
                  <div className="pt-1">
                    <RenderedMarkdown html={campaign.purposeHtml} />
                  </div>
                )}
              </div>

              {/* 3 Fundraising Impact Pillars (instead of ordering instructions) */}
              <div className="grid gap-5 border-y border-stone-200/90 py-5 sm:grid-cols-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-stone-950">{t('cause.pillar1.title')}</h3>
                  <p className="text-xs leading-relaxed text-stone-600">{t('cause.pillar1.text')}</p>
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-stone-950">{t('cause.pillar2.title')}</h3>
                  <p className="text-xs leading-relaxed text-stone-600">{t('cause.pillar2.text')}</p>
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-stone-950">{t('cause.pillar3.title')}</h3>
                  <p className="text-xs leading-relaxed text-stone-600">{t('cause.pillar3.text')}</p>
                </div>
              </div>

              {brand.causeUrl && (
                <div>
                  <a
                    href={brand.causeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-full border border-stone-300 bg-white px-6 py-2.5 text-sm font-semibold text-stone-800 shadow-2xs transition-colors hover:border-brand/50 hover:text-brand"
                  >
                    <span>{t('home.causeLearnMore')}</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 5. CAMPAIGN NOTES (only when infoHtml is configured in admin) */}
      {campaign.infoHtml && (
        <section className="bezel-shell">
          <div className="bezel-core p-6 sm:p-8">
            <h2 className="mb-3 font-sans text-sm font-bold text-stone-900">{t('cause.infoLabel')}</h2>
            <RenderedMarkdown html={campaign.infoHtml} />
          </div>
        </section>
      )}

      {/* 6. OBJECTION-HANDLING FAQ SECTION (#faq) */}
      <section id="faq" className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-3 lg:col-span-4">
          <h2 className="text-3xl font-semibold tracking-[-0.02em] text-stone-950">{t('faq.heading')}</h2>
          {brand.contactEmail && (
            <p className="pt-1 text-sm leading-relaxed text-stone-600">
              {t('faq.contactPrompt')}{' '}
              <a
                href={`mailto:${brand.contactEmail}`}
                className="font-semibold text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand"
              >
                {t('faq.contactAction')}
              </a>
            </p>
          )}
        </div>

        <div className="divide-y divide-stone-200/90 border-y border-stone-200/90 lg:col-span-8">
          {faqs.map((item) => (
            <details key={item.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold text-stone-900 transition-colors hover:text-brand">
                <span>{item.q}</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 shadow-2xs transition-all duration-200 group-open:rotate-45 group-open:border-brand group-open:bg-brand group-open:text-on-brand">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                  </svg>
                </span>
              </summary>
              <p className="mt-3 max-w-[65ch] text-sm leading-relaxed text-stone-600">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
