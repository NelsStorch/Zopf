'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { formatChf, translator, type Locale, type PublicCampaign } from '@zopf/shared';

interface HomeProductMenuProps {
  products: PublicCampaign['products'];
  locale: Locale;
  open: boolean;
  causeTitle: string;
}

export function HomeProductMenu({ products, locale, open, causeTitle }: HomeProductMenuProps) {
  const t = translator(locale);
  const [quantities, setQuantities] = useState<Record<number, number>>({});

  const limits = useMemo(
    () => new Map(products.flatMap((p) => p.sizes.map((s) => [s.id, s.remaining === null ? 99 : Math.min(99, s.remaining)] as const))),
    [products]
  );
  const setQty = (sizeId: number, next: number) =>
    setQuantities((prev) => ({ ...prev, [sizeId]: Math.max(0, Math.min(limits.get(sizeId) ?? 99, next)) }));

  const { pieces, totalRappen, checkoutHref } = useMemo(() => {
    let count = 0;
    let sum = 0;
    const pairs: string[] = [];

    for (const product of products) {
      for (const size of product.sizes) {
        const q = quantities[size.id] ?? 0;
        if (q > 0) {
          count += q;
          sum += q * size.priceRappen;
          pairs.push(`${size.id}:${q}`);
        }
      }
    }

    return {
      pieces: count,
      totalRappen: sum,
      checkoutHref: pairs.length > 0 ? `/bestellen?items=${pairs.join(',')}` : '/bestellen',
    };
  }, [products, quantities]);

  return (
    <div className="space-y-6">
      {products.map((product) => {
        const popularIndex = product.sizes.length >= 2 ? Math.min(1, product.sizes.length - 1) : -1;

        return (
          <article key={product.id} className="bezel-shell">
            <div className="bezel-core overflow-hidden">
              <div className="border-b border-stone-100 bg-stone-50/75 px-5 py-4 sm:px-6">
                <h3 className="text-lg font-bold tracking-tight text-stone-950">{product.name}</h3>
                {product.description && <p className="mt-1 text-sm leading-relaxed text-stone-600">{product.description}</p>}
              </div>

              <div className="divide-y divide-stone-100">
                {product.sizes.map((size, index) => {
                  const q = quantities[size.id] ?? 0;
                  const max = limits.get(size.id) ?? 99;
                  const isPopular = index === popularIndex;

                  return (
                    <div
                      key={size.id}
                      className={`flex items-center justify-between gap-4 px-5 py-4 transition-colors duration-200 sm:px-6 ${
                        q > 0 ? 'bg-brand/[0.04]' : 'hover:bg-stone-50/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold text-stone-950">{size.label}</span>
                          {isPopular && (
                            <span className="rounded-full border border-brand/20 bg-brand/[0.07] px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                              {t('menu.popular')}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                          <span className="font-bold tabular-nums text-stone-800">CHF {formatChf(size.priceRappen, locale)}</span>
                          <span>· {t('order.minPrice')}</span>
                          {q > 0 && (
                            <span className="font-bold tabular-nums text-brand">= CHF {formatChf(size.priceRappen * q, locale)}</span>
                          )}
                        </div>
                        {max === 0 ? (
                          <span className="mt-1 block text-xs font-bold text-red-700">{t('order.soldOut')}</span>
                        ) : (
                          size.remaining !== null &&
                          max <= 20 && (
                            <span className="mt-1 block text-xs font-semibold text-amber-700">{t('order.remaining', { count: max })}</span>
                          )
                        )}
                      </div>

                      {open ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          {q > 0 ? (
                            <>
                              <button
                                type="button"
                                aria-label={`${t('order.less')}: ${product.name} ${size.label}`}
                                onClick={() => setQty(size.id, q - 1)}
                                className="touch-manipulation flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-stone-300 bg-white text-base font-bold text-stone-800 transition-all duration-200 hover:bg-stone-100 active:scale-95"
                              >
                                −
                              </button>
                              <span className="w-8 text-center text-base font-extrabold tabular-nums text-stone-950">{q}</span>
                              <button
                                type="button"
                                aria-label={`${t('order.more')}: ${product.name} ${size.label}`}
                                disabled={q >= max}
                                onClick={() => setQty(size.id, q + 1)}
                                className="touch-manipulation flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-brand text-base font-bold text-on-brand shadow-2xs transition-all duration-200 hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
                              >
                                +
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={max === 0}
                              onClick={() => setQty(size.id, 1)}
                              className="touch-manipulation inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-800 transition-all duration-200 hover:border-brand hover:bg-brand hover:text-on-brand active:scale-[0.98]"
                            >
                              <span aria-hidden="true">+</span>
                              <span>{t('menu.add')}</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="shrink-0 text-base font-bold tabular-nums text-stone-900">
                          CHF {formatChf(size.priceRappen, locale)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </article>
        );
      })}

      {/* Inline checkout action card */}
      {open && (
        <div className="flex flex-col gap-4 rounded-2xl border border-stone-200/90 bg-stone-100/75 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="space-y-1">
            {pieces > 0 ? (
              <>
                <p className="text-base font-bold tabular-nums text-stone-950">
                  {pieces === 1 ? t('menu.selectedOne') : t('menu.selectedMany', { count: pieces })} · CHF {formatChf(totalRappen, locale)}
                </p>
                <p className="text-xs leading-relaxed text-stone-600">{t('menu.roundUpHint', { cause: causeTitle })}</p>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-stone-900">{t('menu.emptyTitle')}</p>
                <p className="text-xs leading-relaxed text-stone-600">{t('menu.emptyHint')}</p>
              </>
            )}
          </div>

          <Link
            href={checkoutHref}
            className="group inline-flex min-h-[48px] shrink-0 items-center justify-center gap-3 whitespace-nowrap rounded-full bg-brand py-2 pl-6 pr-2 text-sm font-bold text-on-brand shadow-xs transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:brightness-110 active:scale-[0.98]"
          >
            <span>{pieces > 0 ? t('menu.continueWithSelection') : t('home.order')}</span>
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/18 text-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:scale-105"
            >
              →
            </span>
          </Link>
        </div>
      )}

      {/* Mobile sticky bottom conversion dock (< sm always, or >= sm only if scrolled on mobile/tablet) */}
      {open && (
        <div
          className={`fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/90 bg-white/95 px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgba(28,25,23,0.09)] glass-pill transition-all lg:hidden ${
            pieces > 0 ? 'block' : 'sm:hidden'
          }`}
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div className="min-w-0">
              {pieces > 0 ? (
                <>
                  <span className="block truncate text-xs font-medium text-stone-500">
                    {pieces === 1 ? t('menu.selectedOne') : t('menu.selectedMany', { count: pieces })}
                  </span>
                  <span className="block text-lg font-extrabold tracking-tight tabular-nums text-stone-950">
                    CHF {formatChf(totalRappen, locale)}
                  </span>
                </>
              ) : (
                <>
                  <span className="block truncate text-xs font-medium text-stone-500">{t('menu.mobileSubline')}</span>
                  <span className="block truncate text-sm font-bold text-stone-950">{causeTitle}</span>
                </>
              )}
            </div>

            <Link
              href={checkoutHref}
              className="group inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-brand py-1.5 pl-5 pr-1.5 text-sm font-bold text-on-brand shadow-sm transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <span>{pieces > 0 ? t('menu.continueWithSelection') : t('home.order')}</span>
              <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-white/18">
                →
              </span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
