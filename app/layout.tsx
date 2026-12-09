import './globals.css';
import type { Metadata } from 'next';

import { Toaster } from "@/components/ui/toaster";
import { Analytics } from '@vercel/analytics/react';
import { QueryProvider } from '@/lib/providers/query-provider';
import { YearProvider } from '@/lib/contexts/year-context';
import { Suspense } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import { currentSeason, extraSeasons } from '@/lib/server/current-season';
import { getBowlYear } from '@/lib/utils';
import { clerkAppearance } from '@/lib/clerk-appearance';
import { EasyModeProvider } from '@/components/easy-mode/easy-mode-provider';
import { getEasyMode } from '@/lib/server/easy-mode';
import { clerkLocalization } from '@/lib/clerk-localization';
import { instrument } from '@/lib/fonts';

const title = "Big George's Football Pool";
const description = 'A college football pickem pool for the Kunberger family.';

// The share image and icons are app/opengraph-image.png, twitter-image.png, icon.png,
// apple-icon.png and favicon.ico; Next adds their tags. metadataBase makes the image URLs absolute.
export const metadata: Metadata = {
  metadataBase: new URL('https://georgesfootballpool.com'),
  title,
  description,
  openGraph: { title, description, siteName: title, type: 'website', url: '/' },
  twitter: { card: 'summary_large_image', title, description },
};

export default async function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const { easy, canSave } = await getEasyMode();
  return (
    <html lang="en" data-easy={easy ? '' : undefined} className={instrument.variable}>
      <body className="flex min-h-screen w-full flex-col">
        <ClerkProvider appearance={clerkAppearance(easy)} localization={clerkLocalization} afterSignOutUrl="/" signInUrl="/sign-in" signInFallbackRedirectUrl="/continue" signUpFallbackRedirectUrl="/continue">
          <QueryProvider>
            <EasyModeProvider initial={easy} canSave={canSave}>
              <Suspense fallback={null}>
                <YearProvider currentYear={currentSeason()} extraSeasons={extraSeasons()} realYear={getBowlYear()}>
                  {children}
                </YearProvider>
              </Suspense>
            </EasyModeProvider>
          </QueryProvider>
          <Toaster />
          <Analytics />
        </ClerkProvider>
      </body>
    </html>
  );
}
