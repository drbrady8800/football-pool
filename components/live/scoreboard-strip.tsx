"use client";
import { useId, useState } from "react";
import { usePathname } from "next/navigation";
import { formatDistanceToNowStrict } from "date-fns";
import { ChevronDown } from "lucide-react";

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
  const pathname = usePathname();
  const gridId = useId();
  const [all, setAll] = useState(false);
  const [ifOpen, setIfOpen] = useState(false);
  // Mobile only: the strip starts collapsed to one row. From sm up it is always shown.
  const [mobileOpen, setMobileOpen] = useState(false);
  const bodyId = useId();

  // Home shows live scores inside its games strip; this keeps querying so the visit still triggers sync.
  if (year !== currentYear || pathname === "/") return null;
  // A failed first load still says so, and the hook keeps retrying.
  if (!data && isError) {
    return (
      <p className="border-b bg-background px-3 py-2 text-xs text-muted-foreground sm:px-6">
        Live scores paused. Trying again shortly.
      </p>
    );
  }
  if (!data || data.games.length === 0) return null;

  const pickByGame = new Map((picks.data?.picks ?? []).map((p) => [p.gameId, p.winningTeamId]));
  const updated = data.updatedAt
    ? `Updated ${formatDistanceToNowStrict(new Date(data.updatedAt), { addSuffix: true })}`
    : "Updating";

  return (
    <section
      aria-labelledby="live-scores-heading"
      className={cn(
        "top-14 z-20 flex flex-col gap-2 border-b bg-background p-3 sm:top-0 sm:px-6",
        // Sticky only while it is short: an open list or the full grid would cover the page.
        !all && !ifOpen && "[@media(min-height:600px)]:sticky"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="live-scores-heading" className="font-display text-xl font-bold">
          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls={bodyId}
            onClick={() => setMobileOpen((o) => !o)}
            className="flex items-center gap-1 sm:pointer-events-none"
          >
            Live scores
            <ChevronDown
              aria-hidden
              className={cn(
                "size-5 transition-transform sm:hidden",
                mobileOpen && "rotate-180"
              )}
            />
          </button>
        </h2>
        <Button
          variant="outline"
          size="compact"
          className={cn(!mobileOpen && "max-sm:hidden")}
          aria-expanded={all}
          aria-controls={gridId}
          onClick={() => setAll((a) => !a)}
        >
          {all ? "Show fewer" : "Show all"}
        </Button>
      </div>
      <div
        id={bodyId}
        className={cn("flex flex-col gap-2", !mobileOpen && "max-sm:hidden")}
      >
        <div
          id={gridId}
          className={cn(
            all
              ? "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 easy:grid-cols-1"
              : "flex snap-x gap-2 overflow-x-auto p-1"
          )}
        >
          {data.games.map((g) => (
            <LiveGameChip
              key={g.id}
              game={g}
              fluid={all}
              pickTeamId={pickByGame.get(g.id) ?? null}
            />
          ))}
        </div>
        {data.ifEndsNow && (
          <IfEndsNow
            rows={data.ifEndsNow}
            playerId={playerId}
            open={ifOpen}
            onToggle={() => setIfOpen((o) => !o)}
          />
        )}
        <p className="text-xs text-muted-foreground">
          {isError ? "Live scores paused. Trying again shortly." : updated}
        </p>
      </div>
    </section>
  );
}
