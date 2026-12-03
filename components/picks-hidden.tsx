"use client";

import { usePathname } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { format } from "date-fns";

import { LockCountdown } from "@/components/lock-countdown";
import { PageHeading, PageShell } from "@/components/page";
import { signInHref } from "@/lib/access";
import type { PicksWindow } from "@/lib/pick-lock";

// Shown wherever other players' picks are still hidden. `unlocks` says what the page will do
// once picks lock; leave it out for the small inline note inside a bigger page.
export function PicksHidden({ window, unlocks }: { window: PicksWindow; unlocks?: string }) {
  const path = usePathname();
  const { isLoaded, isSignedIn } = useUser();
  return (
    <div className="flex max-w-prose flex-col items-start gap-3 rounded-card border bg-card p-4 sm:p-6">
      <p className="text-lg font-semibold">
        {unlocks ? "This page opens when picks lock." : "Everyone's picks show up when picks lock."}
      </p>
      {unlocks && <p>{unlocks} Until then, each player can only see their own picks.</p>}
      {window.locksAt && window.state === "open" && (
        <p className="text-muted-foreground">Picks lock {format(new Date(window.locksAt), "EEEE, MMMM d 'at' h:mm a")}.</p>
      )}
      <LockCountdown window={window} />
      {isLoaded && !isSignedIn && (
        <a className="tap-target inline-flex items-center text-ink underline underline-offset-4" href={signInHref(path)}>
          Sign in to make your own picks
        </a>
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
