"use client";

import { BaseGameCard, PickableGameCard } from "@/components/game-card";
import { getPickStatus, opponentOutLabel, outLabel } from "@/components/game-card/card-logic";
import type { GameWithTeams, Team } from "@/db/types";
import { getPickState, opponentOut } from "@/lib/pick-state";
import type { ReachContext } from "@/lib/reach";

// The one place the picks page draws a game, with the original cards. Open: the pickable card.
// Locked: the base card with the player's pick marked (check, cross or pending) as on the player page.
export type PickGameCardProps = {
  game: GameWithTeams; // a side that is not decided yet has a null team
  selectedTeamId?: string;
  onTeamSelect?: (teamId: string) => void; // set while picks are open and both teams are known
  undecidedLabels?: { home?: string; away?: string };
  seeds?: Record<string, number>; // team id -> CFP seed, for playoff games
  locked?: { winner: Team; loser?: Team; reach: ReachContext } | null; // set after the lock
};

export function PickGameCard({ game, selectedTeamId, onTeamSelect, undecidedLabels, locked, seeds }: PickGameCardProps) {
  if (locked) {
    const { winner, loser, reach } = locked;
    // as on the player page: a pick that can no longer score shows the red X and words
    const dead = getPickState(game, winner.id, reach) === "dead";
    const opponentIsOut = !dead && !!loser && opponentOut(game, { winningTeamId: winner.id, losingTeamId: loser.id }, reach);
    const shown = [game.homeTeam?.id, game.awayTeam?.id].includes(winner.id);
    return (
      <div className="flex flex-col gap-1">
        <BaseGameCard
          game={game}
          keepOrder
          seeds={seeds}
          undecidedLabels={undecidedLabels}
          selectedTeamId={winner.id}
          status={dead ? "incorrect" : getPickStatus(game, winner.id, [])}
          forceIncorrectPick={dead}
          outLabel={dead ? outLabel(game.pointValue) : undefined}
          infoLabel={opponentIsOut && loser ? opponentOutLabel(loser.name) : undefined}
        />
        {!shown && <p className="text-base">Your pick, {winner.name}, is not in this game.</p>}
      </div>
    );
  }
  if (onTeamSelect && !undecidedLabels?.home && !undecidedLabels?.away) {
    return <PickableGameCard game={game} selectedTeamId={selectedTeamId} onTeamSelect={onTeamSelect} seeds={seeds} />;
  }
  return (
    <BaseGameCard
      game={game}
      keepOrder
      seeds={seeds}
      undecidedLabels={undecidedLabels}
      selectable={!!onTeamSelect}
      selectedTeamId={selectedTeamId}
      onTeamSelect={onTeamSelect}
    />
  );
}

// Moves keyboard focus into a card: its first pickable side, else the card itself.
export function focusPickCard(card: HTMLElement) {
  const target = card.querySelector<HTMLElement>('[role="button"]');
  if (target) target.focus({ preventScroll: true });
  else {
    card.tabIndex = -1;
    card.focus({ preventScroll: true });
  }
}
