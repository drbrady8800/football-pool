"use client";
import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";

import { cn } from "@/lib/utils";
import { getRound } from "@/lib/cfp";
import { readableInk } from "@/lib/team-color";
import { type ScoreboardGame, type ScoreboardTeam } from "@/lib/scoreboard";
import SeasonLink from "@/components/season-link";
import { PointsMarker } from "@/components/points-marker";
import { TeamLogo } from "@/components/live/team-logo";

const ROUND_SHORT = ["First Round", "Quarterfinal", "Semifinal", "Championship"] as const;
const ROUND_INDEX = { first: 0, quarterfinal: 1, semifinal: 2, championship: 3 } as const;

export function shortGameName(game: Pick<ScoreboardGame, "name" | "cfpSlot">): string {
  if (game.cfpSlot !== null) return `CFP ${ROUND_SHORT[ROUND_INDEX[getRound(game.cfpSlot)]]}`;
  return game.name ?? "Bowl game";
}

// A changed score lights up once; the first load shows nothing.
function useScoreFlash(score: number | null): number | null {
  const last = useRef<number | null | undefined>(undefined);
  const [flashed, setFlashed] = useState<number | null>(null);
  useEffect(() => {
    if (last.current !== undefined && last.current !== score && score !== null) setFlashed(score);
    last.current = score;
  }, [score]);
  return flashed;
}

function TeamLine({ team, leader, picked }: { team: ScoreboardTeam; leader: boolean; picked: boolean }) {
  const flashed = useScoreFlash(team.score);
  const style = picked && team.color ? { backgroundColor: team.color, color: readableInk(team.color) } : undefined;
  return (
    <div
      className={cn(
        "flex h-10 items-center gap-2 rounded-control px-2 font-display text-xl leading-none",
        leader ? "font-extrabold" : "font-bold",
        !picked && "border bg-card"
      )}
      style={style}
    >
      <TeamLogo url={team.logo} abbreviation={team.abbreviation} className="size-6" />
      <span className="min-w-0 flex-1 truncate">
        {picked && <span className="sr-only">Your pick: </span>}
        {team.abbreviation.trim() || team.name}
      </span>
      {team.score !== null && (
        <span
          key={team.score}
          className={cn("rounded-control px-1 text-right tabular-nums", flashed === team.score && "score-flash")}
        >
          {team.score}
        </span>
      )}
    </div>
  );
}

function statusText(game: ScoreboardGame): string {
  if (game.status === "final") return "Final";
  if (game.status === "live") return "Live";
  return `Starts ${format(new Date(game.kickoff), "h:mm a")}`;
}

export function LiveGameChip({ game, pickTeamId, fluid }: { game: ScoreboardGame; pickTeamId: string | null; fluid?: boolean }) {
  const { home, away } = game;
  const hasScores = home.score !== null && away.score !== null;
  const leadHome = hasScores && home.score! > away.score!;
  const leadAway = hasScores && away.score! > home.score!;
  const text = statusText(game);
  const pts = `${game.pointValue} ${game.pointValue === 1 ? "point" : "points"}`;
  const scoreText = hasScores ? `${away.name} ${away.score}, ${home.name} ${home.score}` : `${away.name} at ${home.name}`;
  const pickTeam = pickTeamId === home.id ? home : pickTeamId === away.id ? away : null;
  const label = [
    `${shortGameName(game)}, ${pts}`,
    scoreText,
    text,
    pickTeam ? `Your pick: ${pickTeam.name}` : "",
    pickLine(game)
  ].filter(Boolean).join(". ");
  return (
    <SeasonLink
      href={`/games/${game.id}`}
      aria-label={label}
      className={cn(
        "flex flex-col gap-1.5 rounded-card border bg-card p-2 text-card-foreground focus-visible:ring-2 focus-visible:ring-ring",
        fluid ? "w-full" : "w-52 shrink-0 snap-start"
      )}
    >
      <span className="flex min-h-6 items-center justify-between gap-2">
        <span className="line-clamp-1 min-w-0 text-xs font-medium">{shortGameName(game)}</span>
        <PointsMarker value={game.pointValue} live={game.status !== "final"} />
      </span>
      <TeamLine team={away} leader={leadAway} picked={!!pickTeamId && pickTeamId === away.id} />
      <TeamLine team={home} leader={leadHome} picked={!!pickTeamId && pickTeamId === home.id} />
      <span className="flex items-center gap-1.5 text-xs font-bold">
        {game.status === "live" && <span aria-hidden className="size-2 shrink-0 rounded-pill bg-foreground" />}
        {text}
      </span>
      {game.picks && game.picks.total > 0 && (
        <span className="text-xs text-muted-foreground">{pickLine(game)}</span>
      )}
    </SeasonLink>
  );
}

function pickLine(game: ScoreboardGame): string {
  const { picks, home, away } = game;
  if (!picks || picks.total === 0 || picks.home + picks.away === 0) return "";
  const top = picks.home >= picks.away ? home : away;
  const n = Math.max(picks.home, picks.away);
  return `${n} of ${picks.total} picked ${top.abbreviation.trim() || top.name}`;
}
