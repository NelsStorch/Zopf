import type { Metadata, Viewport } from 'next';
import { Newsreader, Plus_Jakarta_Sans } from 'next/font/google';
import type { CSSProperties, ReactNode } from 'react';
import { brandStyle, getDynamicBrand } from '@/lib/brand';
import { getI18n } from '@/lib/i18n';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-newsreader',
  display: 'swap',
});

function resolveSiteUrl(): URL {
  const explicit = process.env.PUBLIC_URL?.trim();
  if (explicit) {
    try {
      return new URL(explicit);
    } catch {
      // ignore invalid URL
    }
  }
  const domain = process.env.APP_DOMAIN?.trim();
  if (domain) {
    return new URL(`https://${domain}`);
  }
  return new URL('http://localhost:3000');
}

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getDynamicBrand();
  const title = `${brand.appName} · ${brand.orgName}`;
  const description = brand.causeText || `Frisch gebackene Zöpfe direkt an deine Haustür geliefert (${brand.orgName}).`;

  return {
    metadataBase: resolveSiteUrl(),
    title: { default: title, template: `%s · ${brand.appName}` },
    description,
    icons: { icon: '/brand/favicon' },
    openGraph: {
      type: 'website',
      title,
      description,
      siteName: `${brand.appName} · ${brand.orgName}`,
      images: [
        {
          url: '/images/zopf-hero.jpg',
          width: 1408,
          height: 768,
          alt: `${brand.appName} - ${brand.orgName}`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/images/zopf-hero.jpg'],
    },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const brand = await getDynamicBrand();
  return {
    themeColor: brand.primary,
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const brand = await getDynamicBrand();
  const { locale, t } = await getI18n();

  return (
    <html
      lang={locale}
      style={brandStyle(brand) as CSSProperties}
      className={`${jakarta.variable} ${newsreader.variable} h-full scroll-smooth`}
    >
      <body className="relative flex min-h-dvh flex-col bg-[#fcfbf9] font-sans text-stone-900 selection:bg-brand/15 selection:text-stone-950">
        {/* Subtle GPU-safe fixed paper grain overlay */}
        <div aria-hidden="true" className="grain-overlay pointer-events-none fixed inset-0 z-50 opacity-[0.022]" />

        {/* Skip to content link for keyboard & screen reader accessibility */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-brand focus:px-5 focus:py-2.5 focus:text-sm focus:font-bold focus:text-on-brand focus:shadow-lg"
        >
          {t('ui.skipToContent')}
        </a>

        {/* Floating Island Header (Public) / Cockpit Header (Admin) */}
        <SiteHeader
          brand={brand}
          locale={locale}
          labels={{
            switchLang: t('lang.switch'),
            order: t('home.order'),
            lostLink: t('order.lost.link'),
            offer: t('ui.nav.offer'),
            cause: t('ui.nav.cause'),
            faq: t('ui.nav.faq'),
            navMain: t('ui.nav.main'),
            navMobile: t('ui.nav.mobile'),
            navToggle: t('ui.nav.toggle'),
          }}
        />

        {/* Main Content Area */}
        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          {children}
        </main>

        {/* Context-Aware Footer */}
        <SiteFooter
          brand={brand}
          locale={locale}
          labels={{
            privacy: t('footer.privacy'),
            imprint: t('footer.imprint'),
            contact: t('footer.contact'),
            admin: t('footer.admin'),
            order: t('home.order'),
            lostLink: t('order.lost.link'),
            home: t('ui.nav.home'),
            sectionCampaign: t('footer.sectionCampaign'),
            sectionLegal: t('footer.sectionLegal'),
            sectionAdmin: t('footer.sectionAdmin'),
            projectLink: t('footer.projectLink'),
            privacyBadge: t('footer.privacyBadge'),
            openSource: t('footer.openSource'),
          }}
        />
      </body>
    </html>
  );
}
