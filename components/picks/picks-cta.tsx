"use client";

import { useUser } from "@clerk/nextjs";

import { useViewer } from "@/components/auth/viewer-context";
import { HeaderSignInButton } from "@/components/auth/header-user-button";
import { LockCountdown } from "@/components/lock-countdown";
import SeasonLink from "@/components/season-link";
import { Button } from "@/components/ui/button";
import { Sticker } from "@/components/ui/sticker";
import { useGames } from "@/lib/api/hooks/use-games";
import { usePickSheet } from "@/lib/api/hooks/use-pick-sheet";
import { useYear } from "@/lib/contexts/year-context";
import { picksWindow } from "@/lib/pick-lock";
import { submittedOn } from "@/components/picks/pick-status-bar";

// Home page: only while the current season's picks are open and not all made.
export function PicksCta() {
  const { currentYear } = useYear();
  const viewer = useViewer();
  const { isLoaded, isSignedIn } = useUser();
  const games = useGames(currentYear);
  const sheet = usePickSheet(currentYear, !!viewer);

  if (!isLoaded || !games.data) return null;
  const window = picksWindow(currentYear, games.data, new Date());
  const shell = "flex flex-col items-start gap-3 rounded-card border bg-card p-4";
  // after the lock: only someone who never submitted needs telling
  if (window.state === "locked") {
    if (!viewer || !sheet.data || sheet.data.submitted) return null;
    return (
      <section className={shell} aria-label="Your picks">
        <h2 className="font-display text-2xl">You&apos;re not entered this season</h2>
        <p className="text-base">You didn&apos;t submit your picks before the first game, so nothing counts for you this year.</p>
      </section>
    );
  }
  if (window.state !== "open") return null;

  const heading = <h2 className="font-display text-2xl">Make your picks</h2>;
  if (!isSignedIn) {
    return (
      <section className={shell} aria-label="Make your picks">
        <h2 className="flex items-center gap-3 font-display text-2xl">
          <Sticker variant="star" />
          Picks are open
        </h2>
        <LockCountdown window={window} size="hero" />
        <p className="text-base">You need to sign in to play. Make every pick before the clock runs out.</p>
        <HeaderSignInButton label="Sign in to make your picks" />
      </section>
    );
  }
  if (!viewer || !sheet.data) return null;
  if (sheet.data.submitted) {
    return (
      <section className={shell} aria-label="Your picks">
        <h2 className="font-display text-2xl">Your picks are in</h2>
        <p className="text-base">Submitted {sheet.data.submittedAt ? submittedOn(sheet.data.submittedAt) : ""}. They are final.</p>
        <Button asChild variant="outline" className="min-h-11">
          <SeasonLink href={`/picks?year=${currentYear}`}>View my picks</SeasonLink>
        </Button>
      </section>
    );
  }
  const started = sheet.data.picks.length > 0 || sheet.data.score !== null;
  return (
    <section className={shell} aria-label="Make your picks">
      {heading}
      <p className="text-base">
        {started ? "You have a draft saved, but it isn't submitted." : "You haven't made any picks yet."} You&apos;re not in the pool until you submit every pick.
      </p>
      <LockCountdown window={sheet.data.window} size="hero" />
      <Button asChild className="min-h-11">
        <SeasonLink href={`/picks?year=${currentYear}`}>{started ? "Finish my picks" : "Make my picks"}</SeasonLink>
      </Button>
    </section>
  );
}
