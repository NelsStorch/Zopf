import Link from 'next/link';
import type { ReactNode } from 'react';
import { getDynamicBrand } from '@/lib/brand';
import { getI18n } from '@/lib/i18n';

/**
 * Privacy notice. Describes what this software does; whoever changes how data
 * is handled (new form, new service, other retention) updates this page in the
 * same change and sets LAST_UPDATED anew. Club details come from the environment.
 */
const LAST_UPDATED = '2026-11-25';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('privacy.title') };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-stone-200/85 pt-6">
      <h2 className="text-xl font-semibold tracking-tight text-stone-950">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-stone-700 sm:text-base">{children}</div>
    </section>
  );
}

export default async function PrivacyPage() {
  const brand = await getDynamicBrand();
  const { locale, t } = await getI18n();
  const isEn = locale === 'en';
  const months = Number(process.env.PERSONAL_DATA_RETENTION_MONTHS) || 24;
  const hours = Number(process.env.ORDER_CONFIRM_HOURS) || 48;
  const contact = brand.contactEmail ? (
    <a className="font-semibold text-brand underline underline-offset-4" href={`mailto:${brand.contactEmail}`}>
      {brand.contactEmail}
    </a>
  ) : null;
  const who = [brand.orgName, brand.postalAddress].filter(Boolean).join(', ');

  return (
    <article className="mx-auto max-w-2xl space-y-6 pb-8">
      <div className="space-y-3">
        <Link
          href="/"
          className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-semibold text-stone-500 transition-colors hover:text-brand"
        >
          <span aria-hidden="true">←</span>
          <span>{t('ui.backHome')}</span>
        </Link>
        <h1 className="text-3xl font-semibold tracking-[-0.02em] text-stone-950 sm:text-4xl">{t('privacy.title')}</h1>
        <p className="text-xs font-medium text-stone-500">{isEn ? `As of ${LAST_UPDATED}` : `Stand ${LAST_UPDATED}`}</p>
      </div>

      {isEn ? (
        <>
          <Section title="Who is responsible">
            <p>
              {who}
              {contact && <> · {contact}</>}
            </p>
          </Section>

          <Section title="What we collect and why">
            <p>
              When you order we store your name, e-mail address, delivery address, optionally your phone number and a note, and what you
              ordered. We use this only to deliver your order, to send you the confirmation and, if you choose it, the invoice, and to
              answer your questions.
            </p>
            <p>
              If you tick the reminder box (and confirm your order), we keep your e-mail address and language to write to you once before
              the next campaign. Every such e-mail lets you unsubscribe; 90 days after the reminder we delete the address. You can also
              untick the box on your order page.
            </p>
          </Section>

          <Section title="Who sees your data">
            <p>
              The organising team of {brand.orgName}. The delivery teams see the name, address, phone number, note, the items and the amount
              to collect for the orders on their route; on delivery day this is also kept on their phones so the list works without
              reception, and removed there once the link has expired (two days after delivery) and the page is opened again. E-mails go
              through our mail provider. We do not pass your data on to anyone else and do not use it for advertising.
            </p>
            <p>
              Addresses come from the official building address directory of the Swiss Federal Office of Topography (swisstopo). If your
              address is missing there, we send that address once, without your name, to the search service of geo.admin.ch to find its
              location on the map.
            </p>
          </Section>

          <Section title="How long we keep it">
            <p>
              Unconfirmed orders are deleted after {hours} hours. Names, contact details and addresses of orders are removed {months} months
              after the delivery day; amounts and quantities remain for our accounts without reference to you.
            </p>
          </Section>

          <Section title="Cookies and tracking">
            <p>
              This site uses no tracking and no external fonts or scripts. It only stores the language you picked in a cookie; the team
              members&apos; login uses a session cookie.
            </p>
          </Section>

          <Section title="Server location &amp; hosting">
            <p>
              Our application and database are hosted on servers located in Frankfurt am Main (Germany, European Union). Data processing
              complies with the Swiss Data Protection Act (DSG) as well as the European General Data Protection Regulation (GDPR). Your data
              is never transferred to unauthorized third parties or used for advertising.
            </p>
          </Section>

          <Section title="Your rights">
            <p>
              You can ask what we store about you, have it corrected or deleted, and change or cancel your order until the deadline via the
              link in your e-mail. Write to us{contact && <> at {contact}</>}.
            </p>
          </Section>
        </>
      ) : (
        <>
          <Section title="Verantwortlich">
            <p>
              {who}
              {contact && <> · {contact}</>}
            </p>
          </Section>

          <Section title="Was wir erheben und wozu">
            <p>
              Wenn du bestellst, speichern wir deinen Namen, deine E-Mail-Adresse, die Lieferadresse, freiwillig deine Telefonnummer und
              eine Bemerkung sowie was du bestellt hast. Wir verwenden das nur, um deine Bestellung zu liefern, dir die Bestätigung und
              gegebenenfalls die Rechnung zu schicken und deine Fragen zu beantworten.
            </p>
            <p>
              Kreuzt du die Erinnerung an (und bestätigst die Bestellung), behalten wir deine E-Mail-Adresse und Sprache, um dir vor der
              nächsten Aktion einmal zu schreiben. In jeder solchen Mail kannst du dich abmelden; 90 Tage nach der Erinnerung löschen wir
              die Adresse. Du kannst das Häkchen auch auf deiner Bestellseite wieder entfernen.
            </p>
          </Section>

          <Section title="Wer deine Daten sieht">
            <p>
              Das Organisationsteam des {brand.orgName}. Die Lieferteams sehen für die Bestellungen auf ihrer Route Name, Adresse,
              Telefonnummer, Bemerkung, die Produkte und den zu kassierenden Betrag; diese Angaben liegen am Liefertag auch auf ihren
              Handys, damit die Liste ohne Empfang funktioniert, und werden dort gelöscht, sobald der Link abgelaufen ist (zwei Tage nach
              dem Liefertag) und die Seite wieder geöffnet wird. E-Mails laufen über unseren Mail-Anbieter. Wir geben deine Daten sonst
              niemandem weiter und verwenden sie nicht für Werbung.
            </p>
            <p>
              Die Adressen stammen aus dem amtlichen Gebäudeadressverzeichnis des Bundesamts für Landestopografie (swisstopo). Fehlt deine
              Adresse dort, schicken wir diese Adresse einmal, ohne deinen Namen, an den Suchdienst von geo.admin.ch, um ihre Lage auf der
              Karte zu finden.
            </p>
          </Section>

          <Section title="Wie lange wir sie aufbewahren">
            <p>
              Unbestätigte Bestellungen werden nach {hours} Stunden gelöscht. Namen, Kontaktangaben und Adressen von Bestellungen entfernen
              wir {months} Monate nach dem Liefertag; Beträge und Stückzahlen bleiben für unsere Abrechnung ohne Bezug zu dir.
            </p>
          </Section>

          <Section title="Cookies und Tracking">
            <p>
              Diese Seite verwendet kein Tracking und lädt keine fremden Schriften oder Skripte. Sie speichert nur die gewählte Sprache in
              einem Cookie; das Login des Teams verwendet ein Sitzungs-Cookie.
            </p>
          </Section>

          <Section title="Serverstandort &amp; Hosting">
            <p>
              Unsere Anwendung und Datenbank werden auf Servern in Frankfurt am Main (Deutschland, Europäische Union) betrieben. Die
              Datenverarbeitung erfolgt streng nach dem Schweizer Datenschutzgesetz (DSG) sowie der Datenschutz-Grundverordnung (DSGVO).
              Deine Daten werden niemals zu Werbezwecken verwendet oder an Dritte weitergegeben.
            </p>
          </Section>

          <Section title="Deine Rechte">
            <p>
              Du kannst Auskunft verlangen, was wir über dich gespeichert haben, und es berichtigen oder löschen lassen. Deine Bestellung
              kannst du bis zum Bestellschluss über den Link in deiner E-Mail ändern oder stornieren. Schreib uns
              {contact && <> an {contact}</>}.
            </p>
          </Section>
        </>
      )}
    </article>
  );
}
