'use client';

import { useState } from 'react';
import { DEFAULT_BRAND, translator, type AdminSettingsResponse, type Locale, type OrganizationSettings } from '@zopf/shared';
import { Button, Field, inputClass, Notice } from '@/components/admin/ui';
import { api, errorMessage } from '@/lib/client';

export function SettingsForm({
  locale,
  initialSettings,
  paymentInfo,
}: {
  locale: Locale;
  initialSettings: OrganizationSettings;
  paymentInfo: AdminSettingsResponse['envPaymentInfo'];
}) {
  const t = translator(locale);
  const [settings, setSettings] = useState<OrganizationSettings>(initialSettings);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);

    const payload: OrganizationSettings = {
      orgName: settings.orgName.trim(),
      appName: settings.appName.trim(),
      causeTitle: settings.causeTitle?.trim() || null,
      causeText: settings.causeText?.trim() || null,
      causeUrl: settings.causeUrl?.trim() || null,
      contactEmail: settings.contactEmail?.trim() || null,
      postalAddress: settings.postalAddress?.trim() || null,
      imprintUrl: settings.imprintUrl?.trim() || null,
      primaryColor: settings.primaryColor?.trim() || DEFAULT_BRAND.primary,
      secondaryColor: settings.secondaryColor?.trim() || DEFAULT_BRAND.secondary,
      orderConfirmHours: Number(settings.orderConfirmHours) || 48,
      notifyNotHome: settings.notifyNotHome ?? true,
      notifyDelivered: settings.notifyDelivered ?? false,
    };

    const res = await api<AdminSettingsResponse>('/api/v1/admin/settings', 'PUT', payload);
    setBusy(false);

    if (res.ok && res.data) {
      setSettings(res.data.settings);
      setNotice({ kind: 'ok', text: t('settings.saved') });
      // Scroll smoothly to top to show notice
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setNotice({ kind: 'error', text: errorMessage(locale, res) });
    }
  }

  const resetColorsToCevi = () => {
    setSettings((prev) => ({
      ...prev,
      primaryColor: DEFAULT_BRAND.primary,
      secondaryColor: DEFAULT_BRAND.secondary,
    }));
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100">{t('settings.title')}</h1>
          <p className="mt-1 text-xs text-zinc-500 max-w-2xl dark:text-zinc-400">{t('settings.intro')}</p>
        </div>
      </div>

      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Section 1: Organization & Campaign */}
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-2xs dark:border-zinc-800/80 dark:bg-zinc-900 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <span className="text-lg">🏛️</span>
            <div>
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{t('settings.sectionOrg')}</h2>
              <p className="text-[11px] text-zinc-400">Name und Zweck auf der öffentlichen Seite</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('settings.orgName')} hint="z. B. Cevi Illnau-Effretikon">
              <input
                type="text"
                required
                maxLength={100}
                className={inputClass}
                value={settings.orgName}
                onChange={(e) => setSettings({ ...settings, orgName: e.target.value })}
              />
            </Field>

            <Field label={t('settings.appName')} hint="z. B. Zopfaktion">
              <input
                type="text"
                required
                maxLength={100}
                className={inputClass}
                value={settings.appName}
                onChange={(e) => setSettings({ ...settings, appName: e.target.value })}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('settings.causeTitle')} hint={t('settings.causeTitleHint')}>
              <input
                type="text"
                maxLength={100}
                className={inputClass}
                placeholder="Bau Cevi-Huus"
                value={settings.causeTitle || ''}
                onChange={(e) => setSettings({ ...settings, causeTitle: e.target.value })}
              />
            </Field>

            <Field label={t('settings.causeUrl')} hint={t('settings.causeUrlHint')}>
              <input
                type="url"
                maxLength={200}
                className={inputClass}
                placeholder="https://www.cevihaus.ch/"
                value={settings.causeUrl || ''}
                onChange={(e) => setSettings({ ...settings, causeUrl: e.target.value })}
              />
            </Field>
          </div>

          <Field label={t('settings.causeText')} hint={t('settings.causeHint')}>
            <textarea
              rows={3}
              maxLength={500}
              className={`${inputClass} leading-relaxed resize-y`}
              placeholder="Der gesamte Erlös fliesst direkt in den Bau unseres Cevi-Hauses."
              value={settings.causeText || ''}
              onChange={(e) => setSettings({ ...settings, causeText: e.target.value })}
            />
          </Field>
        </div>

        {/* Section 2: Contact & Legal */}
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-2xs dark:border-zinc-800/80 dark:bg-zinc-900 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <span className="text-lg">📮</span>
            <div>
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{t('settings.sectionLegal')}</h2>
              <p className="text-[11px] text-zinc-400">Wird im Footer, in Bestätigungs-Mails und in der Datenschutzerklärung verwendet</p>
            </div>
          </div>

          <Field label={t('settings.postalAddress')} hint={t('settings.postalAddressHint')}>
            <input
              type="text"
              maxLength={250}
              placeholder="Cevi Illnau-Effretikon, Postfach, 8308 Illnau"
              className={inputClass}
              value={settings.postalAddress || ''}
              onChange={(e) => setSettings({ ...settings, postalAddress: e.target.value })}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('settings.contactEmail')} hint="z. B. zopf@cevi-illnau.ch">
              <input
                type="email"
                maxLength={100}
                placeholder="kontakt@cevi-illnau.ch"
                className={inputClass}
                value={settings.contactEmail || ''}
                onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
              />
            </Field>

            <Field label={t('settings.imprintUrl')} hint="Vollständige URL (mit https://)">
              <input
                type="url"
                maxLength={200}
                placeholder="https://cevi-illnau.ch/impressum"
                className={inputClass}
                value={settings.imprintUrl || ''}
                onChange={(e) => setSettings({ ...settings, imprintUrl: e.target.value })}
              />
            </Field>
          </div>
        </div>

        {/* Section 3: Appearance & Colors */}
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-2xs dark:border-zinc-800/80 dark:bg-zinc-900 space-y-5">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <div className="flex items-center gap-2.5">
              <span className="text-lg">🎨</span>
              <div>
                <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{t('settings.sectionAppearance')}</h2>
                <p className="text-[11px] text-zinc-400">Farbschema für Buttons, Akzente und Hervorhebungen</p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetColorsToCevi}
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            >
              Cevi-Standard (#003d8f / #e20031)
            </button>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <Field label={t('settings.primaryColor')} hint={t('settings.primaryColorHint')}>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    className="h-10 w-12 cursor-pointer rounded-lg border border-zinc-200 bg-white p-1 dark:border-zinc-700 dark:bg-zinc-800"
                    value={settings.primaryColor || DEFAULT_BRAND.primary}
                    onChange={(e) => setSettings({ ...settings, primaryColor: e.target.value })}
                  />
                  <input
                    type="text"
                    maxLength={7}
                    pattern="^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$"
                    className={`${inputClass} font-mono uppercase`}
                    value={settings.primaryColor || ''}
                    placeholder={DEFAULT_BRAND.primary}
                    onChange={(e) => setSettings({ ...settings, primaryColor: e.target.value })}
                  />
                </div>
              </Field>
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-zinc-100 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-800/40">
                <div
                  className="h-6 w-6 rounded-lg shadow-2xs"
                  style={{ backgroundColor: settings.primaryColor || DEFAULT_BRAND.primary }}
                />
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Vorschau Button Primär</span>
              </div>
            </div>

            <div>
              <Field label={t('settings.secondaryColor')} hint={t('settings.secondaryColorHint')}>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    className="h-10 w-12 cursor-pointer rounded-lg border border-zinc-200 bg-white p-1 dark:border-zinc-700 dark:bg-zinc-800"
                    value={settings.secondaryColor || DEFAULT_BRAND.secondary}
                    onChange={(e) => setSettings({ ...settings, secondaryColor: e.target.value })}
                  />
                  <input
                    type="text"
                    maxLength={7}
                    pattern="^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$"
                    className={`${inputClass} font-mono uppercase`}
                    value={settings.secondaryColor || ''}
                    placeholder={DEFAULT_BRAND.secondary}
                    onChange={(e) => setSettings({ ...settings, secondaryColor: e.target.value })}
                  />
                </div>
              </Field>
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-zinc-100 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-800/40">
                <div
                  className="h-6 w-6 rounded-lg shadow-2xs"
                  style={{ backgroundColor: settings.secondaryColor || DEFAULT_BRAND.secondary }}
                />
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Vorschau Sekundär / Akzent</span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 4: System Deadlines */}
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-2xs dark:border-zinc-800/80 dark:bg-zinc-900 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <span className="text-lg">⏱️</span>
            <div>
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{t('settings.sectionSystem')}</h2>
              <p className="text-[11px] text-zinc-400">Automatische Fristen und Systemregeln</p>
            </div>
          </div>

          <div className="max-w-xs">
            <Field label={t('settings.orderConfirmHours')} hint={t('settings.orderConfirmHoursHint')}>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={168}
                  required
                  className={inputClass}
                  value={settings.orderConfirmHours}
                  onChange={(e) => setSettings({ ...settings, orderConfirmHours: Number(e.target.value) })}
                />
                <span className="text-xs text-zinc-500 font-medium whitespace-nowrap">{t('settings.hours')}</span>
              </div>
            </Field>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">{t('settings.deliveryMails')}</legend>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={settings.notifyNotHome ?? true}
                onChange={(e) => setSettings({ ...settings, notifyNotHome: e.target.checked })}
              />
              <span>{t('settings.notifyNotHome')}</span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={settings.notifyDelivered ?? false}
                onChange={(e) => setSettings({ ...settings, notifyDelivered: e.target.checked })}
              />
              <span>{t('settings.notifyDelivered')}</span>
            </label>
          </fieldset>
        </div>

        {/* Section 5: Readonly Payment Info (Server .env security) */}
        <div className="rounded-2xl border border-amber-200/60 bg-amber-50/40 p-6 dark:border-amber-900/40 dark:bg-amber-950/20 space-y-4">
          <div className="flex items-start gap-3">
            <span className="text-xl">🛡️</span>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-amber-950 dark:text-amber-200">{t('settings.sectionPayment')}</h2>
              <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-300">{paymentInfo.notice}</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 pt-2 text-xs">
            <div className="rounded-xl border border-amber-200/70 bg-white/80 p-3.5 dark:border-amber-900/50 dark:bg-zinc-900/80">
              <span className="block font-semibold text-zinc-500 uppercase text-[10px] tracking-wider">{t('settings.paymentIban')}</span>
              <span className="mt-1 block font-mono font-bold text-zinc-800 dark:text-zinc-200">
                {paymentInfo.ibanMasked || (
                  <span className="text-amber-600 font-sans font-normal italic">{t('settings.paymentNotConfigured')}</span>
                )}
              </span>
              {paymentInfo.creditorName && <span className="mt-0.5 block text-zinc-500">{paymentInfo.creditorName}</span>}
            </div>

            <div className="rounded-xl border border-amber-200/70 bg-white/80 p-3.5 dark:border-amber-900/50 dark:bg-zinc-900/80">
              <span className="block font-semibold text-zinc-500 uppercase text-[10px] tracking-wider">{t('settings.paymentTwint')}</span>
              <span className="mt-1 flex items-center gap-1.5 font-bold text-zinc-800 dark:text-zinc-200">
                <span className={`h-2 w-2 rounded-full ${paymentInfo.twintConfigured ? 'bg-emerald-500' : 'bg-zinc-400'}`} />
                {paymentInfo.twintConfigured ? t('settings.paymentTwintActive') : t('settings.paymentTwintInactive')}
              </span>
              <span className="mt-0.5 block text-zinc-500">
                {paymentInfo.twintConfigured ? 'QR-Payload hinterlegt' : 'Kein statischer TWINT QR hinterlegt'}
              </span>
            </div>
          </div>
        </div>

        {/* Submit Bar */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="submit" variant="primary" disabled={busy} className="px-6 py-2.5 text-xs font-bold">
            {busy ? 'Wird gespeichert...' : t('settings.save')}
          </Button>
        </div>
      </form>
    </div>
  );
}
