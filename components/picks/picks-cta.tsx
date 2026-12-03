"use client";

import { useUser } from "@clerk/nextjs";

import { useViewer } from "@/components/auth/viewer-context";
import { HeaderSignInButton } from "@/components/auth/header-user-button";
import { LockCountdown } from "@/components/lock-countdown";
import SeasonLink from "@/components/season-link";
import { Button } from "@/components/ui/button";
import { useGames } from "@/lib/api/hooks/use-games";
import { usePickSheet } from "@/lib/api/hooks/use-pick-sheet";
import { useYear } from "@/lib/contexts/year-context";
import { picksWindow } from "@/lib/pick-lock";
import { pickProgress } from "@/lib/pick-sheet";

// Home page: only while the current season's picks are open and not all made.
export function PicksCta() {
  const { currentYear } = useYear();
  const viewer = useViewer();
  const { isLoaded, isSignedIn } = useUser();
  const games = useGames(currentYear);
  const sheet = usePickSheet(currentYear, !!viewer);

  if (!isLoaded || !games.data) return null;
  const window = picksWindow(currentYear, games.data, new Date());
  if (window.state !== "open") return null;

  const heading = <h2 className="font-display text-2xl">Make your picks</h2>;
  const shell = "flex flex-col items-start gap-3 rounded-card border bg-card p-4";
  if (!isSignedIn) {
    return (
      <section className={shell} aria-label="Make your picks">
        {heading}
        <LockCountdown window={window} />
        <HeaderSignInButton label="Sign in to make your picks" />
      </section>
    );
  }
  if (!viewer || !sheet.data) return null;
  const progress = pickProgress(games.data, sheet.data.picks);
  if (progress.picked >= progress.total && sheet.data.score !== null) return null;
  return (
    <section className={shell} aria-label="Make your picks">
      {heading}
      <p className="text-base">{progress.label}.</p>
      <LockCountdown window={sheet.data.window} />
      <Button asChild className="min-h-11">
        <SeasonLink href={`/picks?year=${currentYear}`}>Make my picks</SeasonLink>
      </Button>
    </section>
  );
}
