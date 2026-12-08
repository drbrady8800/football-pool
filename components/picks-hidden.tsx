"use client";

import { useUser } from "@clerk/nextjs";

import { HeaderSignInButton } from "@/components/auth/header-user-button";
import { LockCountdown } from "@/components/lock-countdown";
import { PageHeading, PageShell } from "@/components/page";
import type { PicksWindow } from "@/lib/pick-lock";

// Shown wherever other players' picks are still hidden. `unlocks` says what the page will do
// once picks lock; leave it out for the small inline note inside a bigger page.
export function PicksHidden({ window, unlocks }: { window: PicksWindow; unlocks?: string }) {
  const { isLoaded, isSignedIn } = useUser();
  return (
    <div className="flex max-w-prose flex-col items-start gap-3 rounded-card border bg-card p-4 sm:p-6">
      <p className="text-lg font-semibold">
        {unlocks ? "This page opens when picks lock." : "Everyone's picks show up when picks lock."}
      </p>
      {unlocks && <p>{unlocks} Until then, each player can only see their own picks.</p>}
      <LockCountdown window={window} size="hero" />
      {isLoaded && !isSignedIn && (
        <>
          <p>You need to sign in to play.</p>
          <HeaderSignInButton label="Sign in to make your picks" />
        </>
      )}
    </div>
  );
}

// A whole page that is waiting on the lock: same frame and heading as the page it stands in for.
export function PicksHiddenPage({ title, description, window, unlocks }: { title: string; description?: string; window: PicksWindow; unlocks: string }) {
  return (
    <PageShell>
      <PageHeading title={title} description={description} />
      <PicksHidden window={window} unlocks={unlocks} />
    </PageShell>
  );
}
