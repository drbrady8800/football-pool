import DashboardBreadcrumbs from '@/components/dashboard-breadcrumbs';
import { DesktopNav, MobileNav } from '@/components/navigation';
import PageTitle from '@/components/page-title';
import { YearSelector } from '@/components/year-selector';
import { EasyModeToggle } from '@/components/easy-mode/easy-mode-toggle';
import { HeaderSignInButton, HeaderUserButton } from '@/components/auth/header-user-button';
import { ScoreboardStrip } from '@/components/live/scoreboard-strip';
import { JoinBanner } from '@/components/auth/join-banner';
import { ViewerProvider, type ClientViewer } from '@/components/auth/viewer-context';
import { getViewer } from '@/lib/server/viewer';

import { Analytics } from '@vercel/analytics/react';
import { TooltipProvider } from '@/components/ui/tooltip';

// Results are public: every visitor sees the pages. Signing in is only for
// taking part, so the header and a banner change with who is looking.
export default async function DashboardLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const viewer = await getViewer();
  const clientViewer: ClientViewer =
    viewer.state === 'player' ? { playerId: viewer.user.id, isAdmin: viewer.user.isAdmin } : null;

  return (
    <ViewerProvider viewer={clientViewer}>
      <TooltipProvider>
        <div className="flex min-h-screen w-full flex-col bg-chalk">
          <DesktopNav />
          <div className="flex flex-col sm:gap-4 sm:py-4 sm:pl-24">
            <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b bg-background px-3 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
              <div className="flex min-w-0 items-center gap-2">
                <MobileNav signedOut={viewer.state === 'signed_out'} />
                <PageTitle />
                <DashboardBreadcrumbs />
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <YearSelector />
                {viewer.state === 'signed_out' ? (
                  <>
                    {/* From sm up; below that the same switch lives at the bottom of the menu sheet. */}
                    <EasyModeToggle className="hidden sm:inline-flex" />
                    <HeaderSignInButton />
                  </>
                ) : (
                  <HeaderUserButton playerId={clientViewer?.playerId ?? null} />
                )}
              </div>
            </header>
            <ScoreboardStrip />
            <main className="grid flex-1 grid-cols-[minmax(0,1fr)] items-start gap-2 p-3 sm:px-6 sm:py-0 md:gap-4">
              {viewer.state === 'unlinked' && <JoinBanner />}
              {children}
            </main>
          </div>
          <Analytics />
        </div>
      </TooltipProvider>
    </ViewerProvider>
  );
}
