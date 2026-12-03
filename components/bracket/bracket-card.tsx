"use client";

import { useRouter } from "next/navigation";

import { BaseGameCard } from "@/components/game-card";
import { getPickStatus, outLabel, pickNotShown } from "@/components/game-card/card-logic";
import { useYearHref } from "@/lib/contexts/year-context";
import { getPickState } from "@/lib/pick-state";
import type { ReachContext } from "@/lib/reach";
import { type Side, slotSides } from "@/lib/bracket-display";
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

// One game of the bracket, drawn with the original game card. A side with no team yet stays empty (the card
// shows "To be decided" / "Winner of ...") and the shown player's pick sits on top.
export function BracketCard({ bracket, view, picks, winners, reach }: Props) {
  const router = useRouter();
  const yearHref = useYearHref();
  const { game } = view;
  const sides = slotSides(bracket, view, winners);
  const teamOf = (s: Side) => ("team" in s ? s.team : null);
  const labelOf = (s: Side) => ("placeholder" in s ? s.placeholder : undefined);
  // Keep the game's own home/away (and its scores) when both teams are known.
  const shown = game.homeTeam && game.awayTeam
    ? game
    : { ...game, homeTeam: teamOf(sides[0]), awayTeam: teamOf(sides[1]), homeTeamId: null, awayTeamId: null };
  const pick = picks?.get(game.id);
  const predicted = sides.some((s) => "team" in s && s.predicted);
  const shownIds = sides.map((s) => ("team" in s ? s.team.id : null));
  const dead = !!pick && getPickState(game, pick.winningTeamId, reach) === "dead";
  const notShown = !!pick && pickNotShown(shownIds, pick.winningTeamId);
  return (
    <div className="flex h-full flex-col gap-1">
      <BaseGameCard
        game={shown as typeof game}
        undecidedLabels={{ home: labelOf(sides[0]), away: labelOf(sides[1]) }}
        status={pick ? (dead ? "incorrect" : getPickStatus(game, pick.winningTeamId, [])) : "none"}
        selectedTeamId={pick?.winningTeamId}
        keepOrder
        forceIncorrectPick={dead}
        outLabel={dead ? outLabel(game.pointValue) : undefined}
        className="isolate cursor-pointer transition-all duration-300"
        onClick={() => router.push(yearHref(`/games/${game.id}`))}
      />
      {picks && !pick && <p className="text-xs text-muted-foreground">No pick</p>}
      {notShown && pick && <p className="text-xs text-muted-foreground">Their pick, {pick.winningTeam.name}, is not in this game</p>}
      {predicted && <p className="text-xs text-muted-foreground">Team shown is their pick to get here</p>}
    </div>
  );
}
