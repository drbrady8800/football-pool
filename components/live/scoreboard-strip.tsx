"use client";
import { useState } from "react";
import { formatDistanceToNowStrict } from "date-fns";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useViewer } from "@/components/auth/viewer-context";
import { useYear } from "@/lib/contexts/year-context";
import { useScoreboard } from "@/lib/api/hooks/use-scoreboard";
import { usePicks } from "@/lib/api/hooks/use-picks";
import { LiveGameChip } from "./live-game-chip";
import { IfEndsNow } from "./if-ends-now";

// Mounted once in the dashboard layout. It always queries the current season, so every
// page visit is also what starts an auto-update on the server.
export function ScoreboardStrip() {
  const { year, currentYear } = useYear();
  const viewer = useViewer();
  const playerId = viewer?.playerId ?? null;
  const { data, isError } = useScoreboard(currentYear);
  const picks = usePicks({ userId: playerId ?? undefined, year: currentYear, enabled: !!playerId && year === currentYear });
  const [all, setAll] = useState(false);

  if (year !== currentYear || !data || data.games.length === 0) return null;

  const pickByGame = new Map((picks.data?.picks ?? []).map((p) => [p.gameId, p.winningTeamId]));
  const updated = data.updatedAt
    ? `Updated ${formatDistanceToNowStrict(new Date(data.updatedAt), { addSuffix: true })}`
    : "Updating";

  return (
    <section
      aria-labelledby="live-scores-heading"
      className="top-14 z-20 flex flex-col gap-2 border-b bg-background p-3 sm:top-0 sm:px-6 [@media(min-height:600px)]:sticky"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="live-scores-heading" className="sr-only font-display text-xl font-bold sm:not-sr-only">Live scores</h2>
        <Button variant="outline" size="compact" aria-expanded={all} onClick={() => setAll((a) => !a)}>
          {all ? "Show fewer" : "Show all"}
        </Button>
      </div>
      <div
        className={cn(
          all
            ? "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 easy:grid-cols-1"
            : "flex snap-x gap-2 overflow-x-auto pb-1"
        )}
      >
        {data.games.map((g) => (
          <LiveGameChip key={g.id} game={g} fluid={all} pickTeamId={pickByGame.get(g.id) ?? null} />
        ))}
      </div>
      {data.ifEndsNow && <IfEndsNow rows={data.ifEndsNow} playerId={playerId} />}
      <p className="text-xs text-muted-foreground">
        {isError ? "Live scores paused. Trying again shortly." : updated}
      </p>
    </section>
  );
}
