import DashboardBreadcrumbs from '@/components/dashboard-breadcrumbs';
import { DesktopNav, MobileNav } from '@/components/navigation';
import { PAGE_GUTTER, PAGE_MAX, PageShell } from '@/components/page/page-shell';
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
          <div className="flex flex-col lg:gap-4 lg:py-4 lg:pl-28">
            <header className="sticky top-0 z-30 flex h-(--header-h) items-center border-b bg-background lg:static lg:h-auto lg:border-0 lg:bg-transparent">
              <div className={`mx-auto flex w-full items-center justify-between gap-2 ${PAGE_MAX} ${PAGE_GUTTER}`}>
              <div className="flex min-w-0 items-center gap-2">
                <MobileNav signedOut={viewer.state === 'signed_out'} />
                <DashboardBreadcrumbs />
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <YearSelector />
                {viewer.state === 'signed_out' ? (
                  <>
                    {/* From md up; below that the same switch lives at the bottom of the menu sheet. */}
                    <EasyModeToggle className="hidden md:inline-flex" />
                    <HeaderSignInButton />
                  </>
                ) : (
                  <HeaderUserButton playerId={clientViewer?.playerId ?? null} />
                )}
              </div>
              </div>
            </header>
            <ScoreboardStrip />
            <main className="grid flex-1 pt-4 lg:pt-0 grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-6">
              {viewer.state === 'unlinked' && (
                <PageShell className="pb-0"><JoinBanner /></PageShell>
              )}
              {children}
            </main>
          </div>
          <Analytics />
        </div>
      </TooltipProvider>
    </ViewerProvider>
  );
}
