import DashboardBreadcrumbs from '@/components/dashboard-breadcrumbs';
import { DesktopNav, MobileNav } from '@/components/navigation';
import { YearSelector } from '@/components/year-selector';
import { HeaderSignInButton, HeaderUserButton } from '@/components/auth/header-user-button';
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
        <main className="flex min-h-screen w-full flex-col bg-muted/40">
          <DesktopNav />
          <div className="flex flex-col sm:gap-4 sm:py-4 sm:pl-14">
            <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b bg-background px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
              <div>
                <MobileNav />
                <DashboardBreadcrumbs />
              </div>
              <div className="flex items-center gap-2">
                <YearSelector />
                {viewer.state === 'signed_out' ? (
                  <HeaderSignInButton />
                ) : (
                  <HeaderUserButton playerId={clientViewer?.playerId ?? null} />
                )}
              </div>
            </header>
            <main className="grid flex-1 items-start gap-2 p-4 sm:px-6 sm:py-0 md:gap-4 bg-muted/40">
              {viewer.state === 'unlinked' && <JoinBanner />}
              {children}
            </main>
          </div>
          <Analytics />
        </main>
      </TooltipProvider>
    </ViewerProvider>
  );
}
