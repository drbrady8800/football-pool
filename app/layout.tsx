import './globals.css';

import { Toaster } from "@/components/ui/toaster";
import { Analytics } from '@vercel/analytics/react';
import { QueryProvider } from '@/lib/providers/query-provider';
import { YearProvider } from '@/lib/contexts/year-context';
import { Suspense } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import { currentSeason, extraSeasons } from '@/lib/server/current-season';
import { getBowlYear } from '@/lib/utils';
import { clerkAppearance } from '@/lib/clerk-appearance';
import { sofia } from '@/lib/fonts';

export const metadata = {
  title: "Big George's Football Pool",
  description:
    'A college football pickem pool for the Kunberger family.',
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={sofia.variable}>
      <body className="flex min-h-screen w-full flex-col">
        <ClerkProvider appearance={clerkAppearance(false)} afterSignOutUrl="/" signInUrl="/sign-in" signInFallbackRedirectUrl="/continue" signUpFallbackRedirectUrl="/continue">
          <QueryProvider>
            <Suspense fallback={null}>
              <YearProvider currentYear={currentSeason()} extraSeasons={extraSeasons()} realYear={getBowlYear()}>
                {children}
              </YearProvider>
            </Suspense>
          </QueryProvider>
          <Toaster />
          <Analytics />
        </ClerkProvider>
      </body>
    </html>
  );
}
