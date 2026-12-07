'use client';

import { type FormEvent, type ReactNode, useMemo, useRef, useState } from 'react';
import {
  donationSuggestions,
  formatChf,
  formatDate,
  MAX_DONATION_RAPPEN,
  parseChf,
  translator,
  type AddressSuggestion,
  type Locale,
  type OrderChange,
  type PaymentMethod,
  type PublicCampaign,
  type PublicOrder,
} from '@zopf/shared';
import { AddressSearch, formatAddress } from '@/components/AddressSearch';

// text-base (16px) on mobile prevents iOS Safari auto-zoom on focus
const inputClass =
  'w-full min-h-[48px] rounded-xl border border-stone-300/95 bg-white px-3.5 py-2.5 text-base sm:text-sm text-stone-950 placeholder:text-stone-400 shadow-2xs transition-colors focus:border-brand focus:outline-hidden focus:ring-2 focus:ring-brand/15';

type AddressState =
  | { mode: 'directory'; picked: Pick<AddressSuggestion, 'id' | 'street' | 'houseNumber' | 'zip' | 'city'> | null }
  | { mode: 'manual'; street: string; houseNumber: string; zip: string; city: string };

/** Editorial checkout step separated by clean hairlines with completion feedback */
function CheckoutStep({
  id,
  stepNumber,
  done,
  title,
  subtitle,
  first = false,
  children,
}: {
  id?: string;
  stepNumber: string;
  done?: boolean;
  title: string;
  subtitle?: string;
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <section id={id} className={`${first ? '' : 'border-t border-stone-200/90 pt-8'} space-y-5`}>
      <div className="flex items-start gap-3.5">
        <span
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-colors duration-200 ${
            done ? 'bg-emerald-700 text-white' : 'bg-stone-900 text-white'
          }`}
        >
          {done ? '✓' : stepNumber}
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold tracking-tight text-stone-950 sm:text-2xl">{title}</h2>
          {subtitle && <p className="mt-1 text-sm leading-relaxed text-stone-600">{subtitle}</p>}
        </div>
      </div>
      <div className="space-y-4 sm:pl-10">{children}</div>
    </section>
  );
}

export function OrderForm({
  locale,
  campaign,
  existing,
  brand,
  preselectedSizeId,
  preselectedQuantities,
  onSubmit,
}: {
  locale: Locale;
  campaign: PublicCampaign;
  existing?: PublicOrder;
  brand?: {
    causeTitle?: string | null;
    causeText?: string | null;
    causeUrl?: string | null;
  } | null;
  preselectedSizeId?: number;
  preselectedQuantities?: Record<number, number>;
  onSubmit: (change: OrderChange, extra: { email: string; consent: boolean; website: string }) => Promise<string | null>;
}) {
  const t = translator(locale);
  const chf = (rappen: number) => `CHF ${formatChf(rappen, locale)}`;
  const errorRef = useRef<HTMLParagraphElement | null>(null);

  const [quantities, setQuantities] = useState<Record<number, number>>(() => {
    if (existing) {
      return Object.fromEntries((existing.items ?? []).filter((i) => i.sizeId !== null).map((i) => [i.sizeId!, i.quantity]));
    }
    const validIds = new Set(campaign.products.flatMap((p) => p.sizes.map((s) => s.id)));
    if (preselectedQuantities) {
      const filtered: Record<number, number> = {};
      for (const [idStr, qty] of Object.entries(preselectedQuantities)) {
        const id = Number(idStr);
        if (validIds.has(id) && qty > 0) filtered[id] = Math.min(99, qty);
      }
      if (Object.keys(filtered).length > 0) return filtered;
    }
    if (preselectedSizeId && validIds.has(preselectedSizeId)) {
      return { [preselectedSizeId]: 1 };
    }
    return {};
  });

  const [donation, setDonation] = useState(existing?.donationRappen ?? 0);
  const [customDonation, setCustomDonation] = useState('');
  const [donationReviewed, setDonationReviewed] = useState(Boolean(existing));
  const [address, setAddress] = useState<AddressState>(() => {
    if (!existing) return { mode: 'directory', picked: null };
    const a = existing.address;
    return a.manual || a.addressId === null
      ? { mode: 'manual', street: a.street, houseNumber: a.houseNumber, zip: a.zip, city: a.city }
      : { mode: 'directory', picked: { id: a.addressId, street: a.street, houseNumber: a.houseNumber, zip: a.zip, city: a.city } };
  });
  const [hasName, setHasName] = useState(Boolean(existing?.customerName));
  const [hasEmail, setHasEmail] = useState(Boolean(existing?.email));
  const [consentChecked, setConsentChecked] = useState(Boolean(existing));
  const [payment, setPayment] = useState<PaymentMethod>(
    existing?.paymentMethod ?? (campaign.qrInvoiceAvailable ? 'QR_INVOICE' : 'ON_DELIVERY')
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sizeLookup = useMemo(() => {
    const map = new Map<number, { productName: string; sizeLabel: string; priceRappen: number }>();
    for (const p of campaign.products) {
      for (const s of p.sizes) {
        map.set(s.id, { productName: p.name, sizeLabel: s.label, priceRappen: s.priceRappen });
      }
    }
    return map;
  }, [campaign]);

  const selectedLines = useMemo(
    () =>
      Object.entries(quantities)
        .filter(([, q]) => q > 0)
        .map(([id, quantity]) => {
          const info = sizeLookup.get(Number(id));
          return info ? { sizeId: Number(id), quantity, ...info } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [quantities, sizeLookup]
  );

  const itemsRappen = selectedLines.reduce((sum, l) => sum + l.priceRappen * l.quantity, 0);
  const pieces = selectedLines.reduce((sum, l) => sum + l.quantity, 0);
  const totalRappen = itemsRappen + donation;
  const suggestions = itemsRappen > 0 ? donationSuggestions(itemsRappen) : [500, 1000, 2000];
  const causeTitle = brand?.causeTitle || t('home.causeTitle');

  const addressComplete =
    address.mode === 'directory'
      ? Boolean(address.picked)
      : address.street.trim().length >= 2 && address.city.trim().length >= 2 && address.zip.trim().length >= 4;

  const contactComplete = hasName && hasEmail;
  const paymentComplete = Boolean(existing) || consentChecked;

  // Goal-Gradient progress calculation across the 5 steps
  const stepsDone = [pieces > 0, donation > 0 || donationReviewed, addressComplete, contactComplete, paymentComplete].filter(
    Boolean
  ).length;
  const progressPercent = Math.round((stepsDone / 5) * 100);

  /** Most pieces of a size this order may hold: what is left plus what this order already has (when changing it). */
  const maxFor = useMemo(() => {
    const own = new Map((existing?.items ?? []).filter((i) => i.sizeId !== null).map((i) => [i.sizeId!, i.quantity]));
    const limits = new Map<number, number>();
    for (const p of campaign.products)
      for (const s of p.sizes) limits.set(s.id, s.remaining === null ? 99 : Math.min(99, s.remaining + (own.get(s.id) ?? 0)));
    return (sizeId: number) => limits.get(sizeId) ?? 99;
  }, [campaign, existing]);

  const setQuantity = (sizeId: number, quantity: number) =>
    setQuantities((q) => ({ ...q, [sizeId]: Math.max(0, Math.min(maxFor(sizeId), quantity)) }));

  const showError = (msg: string) => {
    setError(msg);
    setTimeout(() => {
      errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const items = selectedLines.map((l) => ({ sizeId: l.sizeId, quantity: l.quantity }));
    if (items.length === 0) return showError(t('order.empty'));
    if (address.mode === 'directory' && !address.picked) return showError(t('order.address.required'));

    const change: OrderChange = {
      items,
      donationRappen: donation,
      address:
        address.mode === 'directory'
          ? { kind: 'directory', addressId: address.picked!.id }
          : {
              kind: 'manual',
              street: address.street,
              houseNumber: address.houseNumber,
              zip: address.zip,
              city: address.city,
            },
      customerName: String(form.get('customerName') ?? ''),
      phone: String(form.get('phone') ?? ''),
      notes: String(form.get('notes') ?? ''),
      paymentMethod: payment,
      reminderOptIn: form.get('reminderOptIn') === 'on',
      locale,
    };

    setBusy(true);
    const problem = await onSubmit(change, {
      email: String(form.get('email') ?? ''),
      consent: form.get('consent') === 'on',
      website: String(form.get('website') ?? ''),
    });
    setBusy(false);
    if (problem) showError(problem);
  }

  return (
    <form method="post" onSubmit={submit} className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
      {/* Honeypot anti-bot */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="hp-website">
          Website <input id="hp-website" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {/* LEFT COLUMN: Clean Guided Checkout Steps */}
      <div className="space-y-9 lg:col-span-7">
        {/* Helpful jump bar when breads were already selected on the home page */}
        {!existing && pieces > 0 && (preselectedSizeId || (preselectedQuantities && Object.keys(preselectedQuantities).length > 0)) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-950">
            <span className="font-semibold">✓ {t('checkout.carriedOver', { pieces: t('order.pieces', { count: pieces }) })}</span>
            <a
              href="#step-donation"
              className="whitespace-nowrap font-bold text-brand underline decoration-brand/40 underline-offset-4 hover:decoration-brand"
            >
              {t('checkout.jumpToStep2')} ↓
            </a>
          </div>
        )}

        {/* Step 1: Products */}
        <CheckoutStep
          id="step-products"
          stepNumber="1"
          done={pieces > 0}
          first
          title={t('order.products').replace(/^\d+\.\s*/, '')}
          subtitle={t('checkout.step1.sub')}
        >
          <div className="space-y-5">
            {campaign.products.map((product) => (
              <div key={product.id} className="space-y-2.5">
                <div>
                  <h3 className="text-base font-bold text-stone-950">{product.name}</h3>
                  {product.description && <p className="mt-0.5 text-xs leading-relaxed text-stone-500">{product.description}</p>}
                </div>

                <div className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs">
                  {product.sizes.map((size) => {
                    const q = quantities[size.id] ?? 0;
                    const max = maxFor(size.id);
                    return (
                      <div
                        key={size.id}
                        className={`flex items-center justify-between gap-3 p-4 transition-colors ${
                          q > 0 ? 'bg-brand/[0.04]' : 'hover:bg-stone-50/60'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-stone-950 sm:text-base">{size.label}</span>
                          <span className="mt-0.5 block text-xs text-stone-500">
                            <span className="font-semibold tabular-nums text-stone-800">{chf(size.priceRappen)}</span>
                            <span> · {t('order.minPrice')}</span>
                            {q > 0 && <span className="ml-2 font-bold tabular-nums text-brand">= {chf(size.priceRappen * q)}</span>}
                          </span>
                          {max === 0 ? (
                            <span className="mt-1 block text-xs font-bold text-red-700">{t('order.soldOut')}</span>
                          ) : (
                            size.remaining !== null &&
                            max <= 20 && (
                              <span className="mt-1 block text-xs font-semibold text-amber-700">
                                {t('order.remaining', { count: max })}
                              </span>
                            )
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`${t('order.less')}: ${product.name} ${size.label}`}
                            disabled={q === 0}
                            onClick={() => setQuantity(size.id, q - 1)}
                            className="touch-manipulation flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-stone-300 bg-white text-base font-bold text-stone-800 transition-all hover:bg-stone-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            −
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={q}
                            aria-label={`${product.name} ${size.label}`}
                            onChange={(e) => {
                              const parsed = Number.parseInt(e.target.value.replace(/\D/g, ''), 10);
                              setQuantity(size.id, Number.isNaN(parsed) ? 0 : parsed);
                            }}
                            className="h-11 w-12 rounded-xl border border-stone-200 bg-stone-50 text-center text-base font-extrabold tabular-nums text-stone-950 focus:border-brand focus:bg-white focus:outline-hidden"
                          />
                          <button
                            type="button"
                            aria-label={`${t('order.more')}: ${product.name} ${size.label}`}
                            disabled={q >= max}
                            onClick={() => setQuantity(size.id, q + 1)}
                            className="touch-manipulation flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-brand text-base font-bold text-on-brand shadow-2xs transition-all hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </CheckoutStep>

        {/* Step 2: Voluntary Contribution (Ethical Donation Psychology: Zero-Overhead + Positive Anchors) */}
        <CheckoutStep
          id="step-donation"
          stepNumber="2"
          done={donation > 0 || donationReviewed}
          title={causeTitle}
          subtitle={brand?.causeText || t('order.donation.text')}
        >
          <div className="space-y-5 rounded-2xl border border-stone-200/90 bg-stone-100/75 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/90 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                  <span>✓</span>
                  <span>{t('checkout.ZeroOverheadBadge')}</span>
                </span>
                <p className="max-w-[54ch] text-xs leading-relaxed text-stone-700">{t('checkout.donationImpact', { cause: causeTitle })}</p>
              </div>
              {brand?.causeUrl && (
                <a
                  href={brand.causeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand"
                >
                  <span>{t('home.causeLearnMore')}</span>
                  <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>

            {/* Positive Contribution Anchor Tiles */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {suggestions.map((amount, idx) => {
                const roundsUp = itemsRappen > 0 && (itemsRappen + amount) % 500 === 0 && amount < 500;
                const active = donation === amount && !customDonation;
                const isPopularChoice = idx === Math.min(1, suggestions.length - 1);

                return (
                  <button
                    key={amount}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setDonation(amount);
                      setCustomDonation('');
                      setDonationReviewed(true);
                    }}
                    className={`touch-manipulation flex min-h-[62px] cursor-pointer flex-col items-start justify-between rounded-xl border p-3 text-left transition-all duration-200 active:scale-[0.98] ${
                      active
                        ? 'border-brand bg-brand text-on-brand shadow-sm ring-2 ring-brand/20'
                        : 'border-stone-300/90 bg-white text-stone-900 hover:border-brand/50 hover:bg-white'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        active ? 'text-on-brand/80' : isPopularChoice ? 'text-brand' : 'text-stone-500'
                      }`}
                    >
                      {roundsUp
                        ? t('checkout.donationRoundTag')
                        : isPopularChoice
                          ? `★ ${t('checkout.donationPopular')}`
                          : t('checkout.donationSupportTag')}
                    </span>
                    <span className="mt-1 text-sm font-extrabold tabular-nums">
                      {roundsUp
                        ? t('order.donation.roundUp', { amount: chf(itemsRappen + amount) })
                        : t('order.donation.add', { amount: chf(amount) })}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-col gap-1.5 sm:w-56">
                <label htmlFor="custom-donation" className="text-xs font-semibold text-stone-700">
                  {t('order.donation.custom')}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400">
                    CHF
                  </span>
                  <input
                    id="custom-donation"
                    inputMode="decimal"
                    value={customDonation}
                    placeholder="0.00"
                    className={`${inputClass} pl-12 tabular-nums`}
                    onChange={(e) => {
                      setCustomDonation(e.target.value);
                      const value = parseChf(e.target.value);
                      setDonation(value === null ? 0 : Math.min(value, MAX_DONATION_RAPPEN));
                      setDonationReviewed(true);
                    }}
                  />
                </div>
              </div>

              <button
                type="button"
                aria-pressed={donation === 0 && !customDonation && donationReviewed}
                onClick={() => {
                  setDonation(0);
                  setCustomDonation('');
                  setDonationReviewed(true);
                }}
                className={`touch-manipulation min-h-[44px] cursor-pointer rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                  donation === 0 && !customDonation && donationReviewed
                    ? 'border-stone-400 bg-stone-200/80 text-stone-900'
                    : 'border-stone-300/80 bg-white/80 text-stone-600 hover:border-stone-400 hover:text-stone-900'
                }`}
              >
                {t('order.donation.none')}
              </button>
            </div>

            {donation > 0 && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-xs font-semibold text-emerald-900"
              >
                <span aria-hidden="true">✓</span>
                <span>
                  {t('order.donation.thanks')} (+{chf(donation)})
                </span>
              </p>
            )}
          </div>
        </CheckoutStep>

        {/* Step 3: Delivery Address */}
        <CheckoutStep
          id="step-address"
          stepNumber="3"
          done={addressComplete}
          title={t('order.address.title').replace(/^\d+\.\s*/, '')}
          subtitle={campaign.zipCodes.length > 0 ? t('checkout.addressArea', { zips: campaign.zipCodes.join(', ') }) : undefined}
        >
          {address.mode === 'directory' ? (
            <div className="space-y-3">
              {address.picked ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4">
                  <div>
                    <span className="block font-bold text-stone-950">{formatAddress(address.picked)}</span>
                    <span className="mt-0.5 block text-xs font-medium text-emerald-800">✓ {t('checkout.addressVerified')}</span>
                  </div>
                  <button
                    type="button"
                    className="min-h-[38px] cursor-pointer rounded-full border border-stone-300 bg-white px-4 py-1.5 text-xs font-bold text-stone-800 transition-colors hover:bg-stone-50"
                    onClick={() => setAddress({ mode: 'directory', picked: null })}
                  >
                    {t('order.address.change')}
                  </button>
                </div>
              ) : (
                <AddressSearch
                  locale={locale}
                  endpoint="/api/v1/public/addresses"
                  inputClassName={inputClass}
                  showLabel
                  onSelect={(picked) => setAddress({ mode: 'directory', picked })}
                />
              )}
              <button
                type="button"
                className="inline-flex min-h-[36px] cursor-pointer items-center text-xs font-medium text-stone-500 underline underline-offset-4 hover:text-stone-900"
                onClick={() => setAddress({ mode: 'manual', street: '', houseNumber: '', zip: campaign.zipCodes[0] ?? '', city: '' })}
              >
                {t('order.address.missing')}
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              <p className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
                {t('order.address.manualHint')}
              </p>
              <div className="grid grid-cols-[1fr_5.5rem] gap-3 sm:grid-cols-[1fr_7rem]">
                <div className="space-y-1.5">
                  <label htmlFor="manual-street" className="block text-xs font-semibold text-stone-700">
                    {t('order.address.street')} *
                  </label>
                  <input
                    id="manual-street"
                    required
                    minLength={2}
                    maxLength={120}
                    autoComplete="address-line1"
                    value={address.street}
                    onChange={(e) => setAddress({ ...address, street: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="manual-number" className="block text-xs font-semibold text-stone-700">
                    {t('order.address.number')}
                  </label>
                  <input
                    id="manual-number"
                    maxLength={20}
                    value={address.houseNumber}
                    onChange={(e) => setAddress({ ...address, houseNumber: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="grid grid-cols-[6.5rem_1fr] gap-3 sm:grid-cols-[8rem_1fr]">
                <div className="space-y-1.5">
                  <label htmlFor="manual-zip" className="block text-xs font-semibold text-stone-700">
                    {t('order.address.zip')} *
                  </label>
                  {campaign.zipCodes.length > 0 ? (
                    <select
                      id="manual-zip"
                      value={address.zip}
                      onChange={(e) => setAddress({ ...address, zip: e.target.value })}
                      className={inputClass}
                    >
                      {campaign.zipCodes.map((zip) => (
                        <option key={zip} value={zip}>
                          {zip}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="manual-zip"
                      type="text"
                      required
                      pattern="\d{4}"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      value={address.zip}
                      onChange={(e) => setAddress({ ...address, zip: e.target.value })}
                      className={inputClass}
                    />
                  )}
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="manual-city" className="block text-xs font-semibold text-stone-700">
                    {t('order.address.city')} *
                  </label>
                  <input
                    id="manual-city"
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="address-level2"
                    value={address.city}
                    onChange={(e) => setAddress({ ...address, city: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
              <button
                type="button"
                className="inline-flex min-h-[36px] cursor-pointer items-center text-xs font-medium text-stone-500 underline underline-offset-4 hover:text-stone-900"
                onClick={() => setAddress({ mode: 'directory', picked: null })}
              >
                {t('order.address.backToSearch')}
              </button>
            </div>
          )}
        </CheckoutStep>

        {/* Step 4: Contact Details */}
        <CheckoutStep id="step-contact" stepNumber="4" done={contactComplete} title={t('order.contact.title').replace(/^\d+\.\s*/, '')}>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="field-customerName" className="block text-xs font-semibold text-stone-800">
                {t('order.contact.name')} *
              </label>
              <input
                id="field-customerName"
                name="customerName"
                required
                minLength={2}
                maxLength={120}
                autoComplete="name"
                enterKeyHint="next"
                defaultValue={existing?.customerName}
                onChange={(e) => setHasName(e.target.value.trim().length >= 2)}
                placeholder={t('checkout.namePlaceholder')}
                className={inputClass}
              />
            </div>

            {existing ? (
              <div className="rounded-xl border border-stone-200 bg-stone-100/80 px-4 py-3 text-sm text-stone-800">
                <span className="font-semibold text-stone-500">{t('order.contact.email')}:</span> {existing.email}
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                  <label htmlFor="field-email" className="text-xs font-semibold text-stone-800">
                    {t('order.contact.email')} *
                  </label>
                  <span id="hint-email" className="text-xs text-stone-500">
                    {t('order.contact.emailHint')}
                  </span>
                </div>
                <input
                  id="field-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  required
                  maxLength={200}
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  aria-describedby="hint-email"
                  onChange={(e) => setHasEmail(e.target.value.includes('@'))}
                  placeholder="name@example.ch"
                  className={inputClass}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                <label htmlFor="field-phone" className="text-xs font-semibold text-stone-800">
                  {t('order.contact.phone')}
                </label>
                <span id="hint-phone" className="text-xs text-stone-500">
                  {t('order.contact.phoneHint')}
                </span>
              </div>
              <input
                id="field-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                maxLength={40}
                autoComplete="tel"
                enterKeyHint="next"
                aria-describedby="hint-phone"
                defaultValue={existing?.phone ?? ''}
                placeholder="079 000 00 00"
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                <label htmlFor="field-notes" className="text-xs font-semibold text-stone-800">
                  {t('order.contact.notes')}
                </label>
                <span id="hint-notes" className="text-xs text-stone-500">
                  {t('order.contact.notesHint')}
                </span>
              </div>
              <textarea
                id="field-notes"
                name="notes"
                rows={2}
                maxLength={500}
                aria-describedby="hint-notes"
                defaultValue={existing?.notes ?? ''}
                placeholder={t('checkout.notesPlaceholder')}
                className={inputClass}
              />
            </div>
          </div>
        </CheckoutStep>

        {/* Step 5: Payment & Consent */}
        <CheckoutStep id="step-payment" stepNumber="5" done={paymentComplete} title={t('order.payment.title').replace(/^\d+\.\s*/, '')}>
          <fieldset className="space-y-3">
            <legend className="sr-only">{t('order.payment.title')}</legend>
            {(campaign.qrInvoiceAvailable ? (['QR_INVOICE', 'ON_DELIVERY'] as const) : (['ON_DELIVERY'] as const)).map((method) => {
              const isSelected = payment === method;
              return (
                <label
                  key={method}
                  className={`relative flex min-h-[64px] cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition-all ${
                    isSelected ? 'border-brand bg-brand/[0.04] ring-1 ring-brand' : 'border-stone-300/90 bg-white hover:border-stone-400'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={isSelected}
                    onChange={() => setPayment(method)}
                    className="mt-1 h-4 w-4 shrink-0 accent-brand focus:ring-brand"
                  />
                  <div className="flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-stone-950 sm:text-base">
                        {t(method === 'QR_INVOICE' ? 'order.payment.qr' : 'order.payment.onDelivery')}
                      </span>
                      {method === 'QR_INVOICE' && (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-900">
                          {t('checkout.recommended')}
                        </span>
                      )}
                    </div>
                    <span className="block text-xs leading-relaxed text-stone-600">
                      {t(method === 'QR_INVOICE' ? 'order.payment.qrHint' : 'order.payment.onDeliveryHint')}
                    </span>
                  </div>
                </label>
              );
            })}
          </fieldset>

          <div className="space-y-3.5 border-t border-stone-200/90 pt-5">
            <label className="flex min-h-[38px] cursor-pointer items-start gap-3 text-sm leading-relaxed text-stone-700">
              <input
                name="reminderOptIn"
                type="checkbox"
                defaultChecked={existing?.reminderOptIn ?? false}
                className="mt-1 h-4 w-4 shrink-0 rounded border-stone-300 accent-brand focus:ring-brand"
              />
              <span>{t('order.reminder')}</span>
            </label>
            {!existing && (
              <label className="flex min-h-[38px] cursor-pointer items-start gap-3 text-sm leading-relaxed text-stone-800">
                <input
                  name="consent"
                  type="checkbox"
                  required
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 rounded border-stone-300 accent-brand focus:ring-brand"
                />
                <span>
                  {t('order.consent', { privacy: '§' })
                    .split('§')
                    .flatMap((part, i) =>
                      i === 0
                        ? [part]
                        : [
                            <a
                              key="p"
                              href="/datenschutz"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-brand underline underline-offset-4"
                            >
                              {t('order.privacy')}
                            </a>,
                            part,
                          ]
                    )}
                </span>
              </label>
            )}
          </div>
        </CheckoutStep>

        {/* Inline Error Banner */}
        {error && (
          <p
            ref={errorRef}
            role="alert"
            aria-live="assertive"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm font-semibold text-red-800"
          >
            {error}
          </p>
        )}
      </div>

      {/* RIGHT COLUMN (Desktop): Double-Bezel Sticky Order Receipt with Goal-Gradient Progress */}
      <aside className="hidden lg:col-span-5 lg:sticky lg:top-28 lg:block">
        <div className="bezel-shell">
          <div className="bezel-core overflow-hidden">
            <div className="space-y-3 border-b border-stone-100 bg-stone-50/80 px-6 py-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="block text-xs font-semibold text-stone-500">{t('checkout.receiptLabel')}</span>
                  <span className="block text-sm font-bold text-stone-950">{formatDate(campaign.deliveryDate, locale)}</span>
                </div>
                <span className="rounded-full border border-stone-200 bg-white px-3 py-1 text-xs font-bold tabular-nums text-stone-800">
                  {t('order.pieces', { count: pieces })}
                </span>
              </div>

              {/* Goal-Gradient progress bar */}
              <div className="space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200/80">
                  <div
                    className="h-full rounded-full bg-brand transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span className="block text-[11px] font-medium tabular-nums text-stone-500">
                  {t('checkout.progressReady', { done: stepsDone, total: 5 })}
                </span>
              </div>
            </div>

            <div className="space-y-5 p-6">
              {selectedLines.length === 0 ? (
                <p className="py-3 text-sm leading-relaxed text-stone-500">{t('checkout.emptyReceipt')}</p>
              ) : (
                <ul className="divide-y divide-stone-100 text-sm">
                  {selectedLines.map((line) => (
                    <li key={line.sizeId} className="flex items-baseline justify-between gap-3 py-2.5">
                      <span className="text-stone-700">
                        <span className="font-bold tabular-nums text-stone-950">{line.quantity} ×</span> {line.productName} {line.sizeLabel}
                      </span>
                      <span className="shrink-0 font-bold tabular-nums text-stone-950">{chf(line.priceRappen * line.quantity)}</span>
                    </li>
                  ))}
                  {donation > 0 && (
                    <li className="flex items-baseline justify-between gap-3 py-2.5 text-emerald-800">
                      <span className="font-semibold">{t('summary.donation')}</span>
                      <span className="shrink-0 font-bold tabular-nums">+{chf(donation)}</span>
                    </li>
                  )}
                </ul>
              )}

              <div className="flex items-baseline justify-between border-t border-stone-200 pt-4">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500">{t('order.summary')}</span>
                <span className="text-3xl font-extrabold tracking-tight tabular-nums text-stone-950">{chf(totalRappen)}</span>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="group flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-3 rounded-full bg-brand py-2 pl-6 pr-2 text-base font-bold text-on-brand shadow-[0_12px_28px_-10px_rgba(28,25,23,0.3)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? (
                  <span>{t('common.loading')}</span>
                ) : (
                  <>
                    <span>
                      {existing
                        ? t('order.save')
                        : pieces > 0
                          ? t('checkout.submitWithTotal', { total: chf(totalRappen) })
                          : t('order.submit')}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-white/18 text-base transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5"
                    >
                      →
                    </span>
                  </>
                )}
              </button>

              <p className="text-center text-xs leading-relaxed text-stone-500">
                {pieces === 0 ? t('checkout.selectAtLeastOne') : t('checkout.trustMicro')}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* MOBILE STICKY BOTTOM CHECKOUT BAR (< lg) */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-stone-200/90 bg-white/95 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] shadow-[0_-8px_28px_rgba(28,25,23,0.09)] glass-pill lg:hidden">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-stone-500">
              {t('order.pieces', { count: pieces })}
              {donation > 0 && <span className="font-semibold text-emerald-700"> · +{chf(donation)}</span>}
            </div>
            <div className="text-xl font-extrabold tracking-tight tabular-nums text-stone-950">{chf(totalRappen)}</div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="touch-manipulation flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-brand py-1.5 pl-5 pr-1.5 text-sm font-bold text-on-brand shadow-xs transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? (
              <span className="px-3">{t('common.loading')}</span>
            ) : (
              <>
                <span>{existing ? t('order.save') : t('order.submit')}</span>
                <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-white/18">
                  →
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
