import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './globals.css';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { SimulatedDataBadge } from '@/components/common/SimulatedDataBadge';
import { OrganizationJsonLd, WebSiteJsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = {
  metadataBase: new URL('https://goldpriceplatform.com'),
  title: {
    default: 'منصة أسعار الذهب | أسعار الذهب اليوم بالريال السعودي',
    template: '%s | منصة أسعار الذهب',
  },
  description: 'متابعة حية ومحدثة لأسعار الذهب بالريال السعودي والدولار، أسعار جرام عيار 24، 22، 21، 18، الأونصة، والسبائك وحاسبة الذهب والزكاة.',
  keywords: ['سعر الذهب اليوم في السعودية', 'سعر جرام الذهب عيار 21', 'سعر الذهب عيار 24', 'سعر أونصة الذهب', 'حاسبة الذهب', 'زكاة الذهب'],
  authors: [{ name: 'فريق منصة أسعار الذهب' }],
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: 'website',
    locale: 'ar_SA',
    url: 'https://goldpriceplatform.com/sa',
    siteName: 'منصة أسعار الذهب',
    title: 'منصة أسعار الذهب | تحديثات لحظية وحاسبات ذكية',
    description: 'المنصة العربية المتخصصة في أسعار الذهب والمعادن الثمينة وحاسبات المصنعية والزكاة.',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Opt into dynamic SSR per request so Next.js attaches the middleware CSP nonce
  // to inline hydration scripts across all HTML routes (avoiding static-nonce mismatch).
  const reqHeaders = await headers();
  const nonce = reqHeaders.get('x-nonce') ?? undefined;
  void nonce;

  return (
    <html lang="ar" dir="rtl">
      <head>
        <OrganizationJsonLd />
        <WebSiteJsonLd />
      </head>
      <body className="min-h-screen flex flex-col bg-surface-light text-navy-900 antialiased font-arabic">
        <SimulatedDataBadge />
        <Header />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
