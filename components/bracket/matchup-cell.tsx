"use client";

import { SeedSticker, Sticker } from "@/components/ui/sticker";
import Link from "next/link";
import { format } from "date-fns";
import { Check, X } from "lucide-react";

import { TeamLogo } from "@/components/live/team-logo";
import { PointsMarker } from "@/components/points-marker";
import { hasResult, shouldShowScore, type PickStatus } from "@/components/game-card/card-logic";
import type { GameWithTeams, Team } from "@/db/types";
import { cn } from "@/lib/utils";

export type CellRow = { team: Team | null; label?: string; score: number | null; pick: boolean; seed?: number };

type Props = {
  game: GameWithTeams;
  href: string;
  rows: [CellRow, CellRow];
  // The shown player's pick result on this game; "none" when no player is shown or they have no pick here.
  status: PickStatus | "none";
  dead: boolean;
  outLabel?: string;
};

const placeText = (r: CellRow) => r.team?.name ?? r.label ?? "To be decided";

// "Final", "Live", or the kickoff time, kept small above the box.
function whenText(game: GameWithTeams): string {
  if (game.isComplete) return "Final";
  if (game.liveStatus === "in_progress") return "Live";
  return format(new Date(game.gameDate), "MMM d, h:mm a");
}

function Row({ row, game, showScore, status }: { row: CellRow; game: GameWithTeams; showScore: boolean; status: Props["status"] }) {
  const won = hasResult(game) && !!row.team && row.team.id === game.winningTeamId;
  const lost = hasResult(game) && !!row.team && !won;
  const mark = row.pick && status !== "none"
    ? (status === "correct" ? { icon: Check, word: "Won", cls: "text-turf" }
      : status === "incorrect" ? { icon: X, word: "Lost", cls: "text-miss" }
      : { icon: null, word: "Their pick", cls: "text-muted-foreground" })
    : null;
  return (
    <div className={cn(
      "flex min-h-11 items-center gap-2 px-2 py-1 easy:min-h-14",
      won && "bg-secondary font-bold",
      lost && "text-muted-foreground",
      !row.team && "italic text-muted-foreground"
    )}>
      <TeamLogo url={row.team?.logoUrl ?? null} abbreviation={row.team?.abbreviation ?? "TBD"} className={cn("size-7", !row.team && "opacity-50")} />
      <span className="min-w-0 flex-1 text-sm leading-tight [overflow-wrap:anywhere]">{placeText(row)}</span>
      {row.team && row.seed && <SeedSticker seed={row.seed} />}
      {row.pick && <Sticker variant="star" size="sm" label={status === "none" ? "Your pick" : undefined} />}
      {mark && (
        <span className={cn("flex shrink-0 items-center gap-1 text-xs font-bold not-italic", mark.cls)}>
          {mark.icon && <mark.icon aria-hidden className="size-4" />}<span className="sr-only">{mark.word === "Their pick" ? mark.word : `Their pick, ${mark.word.toLowerCase()}`}</span>
        </span>
      )}
      {showScore && <span className="w-8 shrink-0 text-right text-base font-bold tabular-nums">{row.score ?? "-"}</span>}
    </div>
  );
}

// One matchup of the bracket: two stacked team rows in a bordered box, the whole box a link to the game.
export function MatchupCell({ game, href, rows, status, dead, outLabel }: Props) {
  const showScore = shouldShowScore(game);
  const live = game.liveStatus === "in_progress" && !game.isComplete;
  return (
    <div className="flex w-full flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className={cn(live && "font-bold text-foreground")}>{whenText(game)}</span>
        <PointsMarker value={game.pointValue} live={!game.isComplete} />
      </div>
      <Link
        href={href}
        className="block overflow-hidden rounded-md border-2 border-input bg-card text-card-foreground outline-none transition-colors hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <span className="sr-only">{game.name ?? "Game"}: </span>
        <div className="divide-y divide-border">
          {rows.map((r, i) => (
            <Row key={i} row={r} game={game} showScore={showScore} status={status} />
          ))}
        </div>
      </Link>
      {dead && outLabel && (
        <p className="flex items-center gap-1 text-xs font-bold text-miss"><X aria-hidden className="size-4 shrink-0" />{outLabel}</p>
      )}
    </div>
  );
}

export function MatchupCellSkeleton() {
  return (
    <div className="flex w-full flex-col gap-1" aria-hidden>
      <div className="h-4 w-24 animate-pulse rounded bg-muted" />
      <div className="divide-y divide-border overflow-hidden rounded-md border-2 border-border">
        {[0, 1].map((i) => (
          <div key={i} className="flex min-h-11 items-center gap-2 px-2">
            <div className="size-7 animate-pulse rounded-full bg-muted" />
            <div className="h-4 w-32 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
