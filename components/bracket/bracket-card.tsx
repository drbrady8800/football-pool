"use client";

import { GameCard } from "@/components/game-card";
import { placeholderTeam, type Side, slotSides } from "@/lib/bracket-display";
import { getPickState } from "@/lib/pick-state";
import type { ReachContext } from "@/lib/reach";
import type { SeasonBracket, BracketSlotView } from "@/lib/season-bracket";
import type { SlotWinners } from "@/lib/user-bracket";
import type { PickWithGameTeamUser } from "@/db/types";

type Props = {
  bracket: SeasonBracket;
  view: BracketSlotView;
  picks: Map<string, PickWithGameTeamUser> | null; // gameId -> the shown player's pick; null = results only
  winners: SlotWinners | null;
  reach: ReachContext;
};

// One game of the bracket: the shared game card, with unknown sides filled in and the shown player's pick on top.
export function BracketCard({ bracket, view, picks, winners, reach }: Props) {
  const { game } = view;
  const sides = slotSides(bracket, view, winners);
  const teamOf = (s: Side) => ("team" in s ? s.team : placeholderTeam(s.placeholder));
  // Keep the game's own home/away (and its scores) when both teams are known.
  const shown = game.homeTeam && game.awayTeam
    ? game
    : { ...game, homeTeam: teamOf(sides[0]), awayTeam: teamOf(sides[1]), homeTeamId: null, awayTeamId: null };
  const pick = picks?.get(game.id);
  const predicted = sides.some((s) => "team" in s && s.predicted);
  return (
    <div className="flex h-full flex-col gap-1">
      <GameCard
        game={shown}
        href={`/games/${game.id}`}
        pick={pick ? {
          winner: pick.winningTeam,
          state: getPickState(game, pick.winningTeamId, reach),
          pointsEarned: pick.pointsEarned === null ? null : Number(pick.pointsEarned)
        } : undefined}
      />
      {picks && !pick && <p className="text-xs text-muted-foreground">No pick</p>}
      {predicted && <p className="text-xs text-muted-foreground">Team shown is their pick to get here</p>}
    </div>
  );
}
