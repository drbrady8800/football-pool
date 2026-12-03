"use client";
import { format } from "date-fns";
import { Check, Clock, Radio, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { getRound, type CfpRound } from "@/lib/cfp";
import { displayStatus } from "@/lib/live";
import { type PickState } from "@/lib/pick-state";
import { type GameWithTeams, type Team } from "@/db/types";
import SeasonLink from "@/components/season-link";
import { PointsMarker } from "@/components/points-marker";
import { genericTeam } from "./generic-team";
import { TeamLogo } from "./team-logo";
import { TeamRow, type RowFill } from "./team-row";

const ROUND_NAMES: Record<CfpRound, string> = {
  first: "CFP First Round",
  quarterfinal: "CFP Quarterfinal",
  semifinal: "CFP Semifinal",
  championship: "CFP Championship"
};

export type GameCardProps = {
  game: GameWithTeams;
  href?: string;
  pick?: { winner: Team; state: PickState; pointsEarned: number | null; opponentOut?: Team };
  selection?: { teamId?: string; onSelect: (teamId: string) => void };
};

function Status({ game, pick, selectionMode }: { game: GameWithTeams; pick: GameCardProps["pick"]; selectionMode?: boolean }) {
  const base = "flex items-center gap-1 text-xs";
  const date = format(new Date(game.gameDate), "EEE MMM d, h:mm a");
  switch (pick?.state) {
    case "dead":
      return (
        <p className={cn(base, "font-bold text-miss")}>
          <X aria-hidden className="size-4 shrink-0" />
          Out, {game.pointValue} {game.pointValue === 1 ? "pt" : "pts"} lost
        </p>
      );
    case "correct":
      return (
        <p className={cn(base, "font-bold text-turf")}>
          <Check aria-hidden className="size-4 shrink-0" />
          {pick.pointsEarned === null ? "Won" : `Won ${pick.pointsEarned} ${pick.pointsEarned === 1 ? "pt" : "pts"}`}
        </p>
      );
    case "incorrect":
      return <p className={cn(base, "font-bold text-miss")}><X aria-hidden className="size-4 shrink-0" />Lost</p>;
    case "undecided":
      return <p className={cn(base, "text-muted-foreground")}><Clock aria-hidden className="size-4 shrink-0" />Final, winner not posted</p>;
  }
  if (!selectionMode && displayStatus(game, new Date()) === "live") {
    return (
      <p className={cn(base, "font-bold")}>
        <Radio aria-hidden className="size-4 shrink-0" />
        Live
      </p>
    );
  }
  if (!pick && game.isComplete) return <p className={cn(base, "text-muted-foreground")}>Final</p>;
  return <p className={cn(base, "text-muted-foreground")}>{date}</p>;
}

export function GameCard({ game, href, pick, selection }: GameCardProps) {
  const home = game.homeTeam ?? genericTeam;
  const away = game.awayTeam ?? genericTeam;
  const name = game.cfpSlot !== null ? ROUND_NAMES[getRound(game.cfpSlot)] : game.name;
  const showScores = game.homeTeamScore !== null && game.awayTeamScore !== null;
  const pickInGame = pick && (pick.winner.id === home.id || pick.winner.id === away.id);

  const fillFor = (team: { id: string }): RowFill => {
    if (pick) {
      if (team.id !== pick.winner.id) return null;
      return pick.state === "correct" ? "win" : pick.state === "incorrect" ? "loss" : pick.state === "alive" ? "team" : "drained";
    }
    if (selection) return team.id === selection.teamId ? "team" : null;
    return game.isComplete && game.winningTeamId === team.id ? "team" : null;
  };

  const rows = [
    { key: "home", team: home, score: showScores ? game.homeTeamScore : null },
    { key: "away", team: away, score: showScores ? game.awayTeamScore : null }
  ].map(({ key, team, score }) => (
    <TeamRow
      key={key}
      team={team}
      score={score}
      fill={fillFor(team)}
      isPick={pick?.winner.id === team.id}
      lost={game.isComplete && game.winningTeamId !== null && game.winningTeamId !== team.id}
      selected={selection ? team.id === selection.teamId : undefined}
      disabled={team === genericTeam}
      onSelect={selection ? () => selection.onSelect(team.id) : undefined}
    />
  ));

  const live = pick ? pick.state === "alive" : !game.isComplete;
  const rootClass = cn(
    "@container flex h-full min-w-0 flex-col gap-1.5 rounded-card border bg-card p-2 text-card-foreground",
    href && "focus-visible:ring-2 focus-visible:ring-ring motion-safe:active:scale-[0.98]"
  );
  const body = (
    <>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <p className="line-clamp-1 min-w-0 text-xs font-medium" title={game.name ?? undefined}>{name}</p>
        <PointsMarker value={game.pointValue} live={live} />
      </div>
      {rows}
      {pick && !pickInGame && (
        <p className="flex items-center gap-1.5 text-xs font-bold">
          <TeamLogo url={pick.winner.logoUrl} abbreviation={pick.winner.abbreviation} className="size-5" />
          <span className="sr-only">Pick: {pick.winner.name}</span>
          <span aria-hidden>Picked {pick.winner.abbreviation.trim() || pick.winner.name}</span>
        </p>
      )}
      <Status game={game} pick={pick} selectionMode={!!selection} />
      {pick?.state === "alive" && pick.opponentOut && (
        <p className="text-xs text-muted-foreground">
          <span className="@2xs:hidden">{pick.opponentOut.abbreviation.trim() || pick.opponentOut.name}</span>
          <span className="hidden @2xs:inline">{pick.opponentOut.name}</span> is out. Your pick can still win.
        </p>
      )}
    </>
  );
  // Dead styling (gray row, grayscale logo, crossed-out name, "Out, N pts lost") lives in TeamRow and Status.
  return href ? (
    <SeasonLink href={href} data-pick-state={pick?.state} className={cn(rootClass, "block")}>
      <span className="flex h-full flex-col gap-1.5">{body}</span>
    </SeasonLink>
  ) : (
    <div data-pick-state={pick?.state} className={rootClass}>{body}</div>
  );
}
