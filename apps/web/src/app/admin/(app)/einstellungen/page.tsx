import { redirect } from 'next/navigation';
import type { AdminSettingsResponse, SessionUser } from '@zopf/shared';
import { serverApi } from '@/lib/api';
import { getI18n } from '@/lib/i18n';
import { SettingsForm } from './SettingsForm';

export const metadata = { title: 'Einstellungen · OK-Cockpit' };

export default async function AdminSettingsPage() {
  const { locale } = await getI18n();
  const [{ data: user }, { data: settingsData }] = await Promise.all([
    serverApi<SessionUser>('/api/v1/auth/me'),
    serverApi<AdminSettingsResponse>('/api/v1/admin/settings'),
  ]);

  if (!user) redirect('/admin/login');

  return (
    <SettingsForm
      locale={locale}
      initialSettings={
        settingsData?.settings ?? {
          orgName: 'Cevi',
          appName: 'Zopfaktion',
          causeTitle: 'Bau Cevi-Huus',
          causeText: 'Der gesamte Erlös fliesst direkt in den Bau unseres Cevi-Hauses.',
          causeUrl: 'https://www.cevihaus.ch/',
          contactEmail: null,
          postalAddress: null,
          imprintUrl: null,
          primaryColor: '#003d8f',
          secondaryColor: '#e20031',
          orderConfirmHours: 48,
          notifyNotHome: true,
          notifyDelivered: false,
        }
      }
      paymentInfo={
        settingsData?.envPaymentInfo ?? {
          isIbanConfigured: false,
          ibanMasked: null,
          creditorName: null,
          creditorAddress: null,
          creditorZipCity: null,
          twintConfigured: false,
          notice:
            'Zahlungs- und Kontodaten (IBAN, TWINT) bleiben fest in der Server-Umgebung (.env) hinterlegt und können nicht über das Webinterface manipuliert werden.',
        }
      }
    />
  );
}
