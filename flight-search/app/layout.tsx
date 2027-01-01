import type { Metadata, Viewport } from 'next';
import { Inter, Figtree } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/lib/auth-context';
import { Toaster } from 'sonner';
import { UsageTracking } from '@/components/UsageTracking';
import { SITE_URL } from '@/lib/site';

const inter = Inter({ subsets: ['latin'] });
const figtree = Figtree({ subsets: ['latin'], variable: '--font-figtree' });

export const viewport: Viewport = { themeColor: '#2440e6' };

export const metadata: Metadata = {
  title: 'FliteSmart — Find Flexible Flight Deals',
  description:
    'Search flights and hotels with flexible dates, and see how each fare compares with recent prices. No booking fees.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || SITE_URL),
  openGraph: {
    title: 'FliteSmart — Find Flexible Flight Deals',
    description: 'Flexible date search, real price history, and deal ratings. No booking fees.',
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'FliteSmart' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FliteSmart — Find Flexible Flight Deals',
    description: 'Flexible date search, real price history, and deal ratings. No booking fees.',
    images: ['/og-image.png'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={figtree.variable}>
      <body className={inter.className}>
        <AuthProvider>
          {children}
        </AuthProvider>
        <UsageTracking />
        <Toaster
          position="bottom-right"
          toastOptions={{
            classNames: {
              toast: 'font-sans',
            },
          }}
        />
      </body>
    </html>
  );
}
