"use client";

import { BaseGameCard, PickableGameCard } from "@/components/game-card";
import { getPickStatus } from "@/components/game-card/card-logic";
import type { GameWithTeams, Team } from "@/db/types";

// The one place the picks page draws a game, with the original cards. Open: the pickable card.
// Locked: the base card with the player's pick marked (check, cross or pending) as on the player page.
export type PickGameCardProps = {
  game: GameWithTeams; // a side that is not decided yet has a null team
  selectedTeamId?: string;
  onTeamSelect?: (teamId: string) => void; // set while picks are open and both teams are known
  undecidedLabels?: { home?: string; away?: string };
  locked?: { winner: Team; eliminated: string[] } | null; // set after the lock
};

export function PickGameCard({ game, selectedTeamId, onTeamSelect, undecidedLabels, locked }: PickGameCardProps) {
  if (locked) {
    const { winner, eliminated } = locked;
    const shown = [game.homeTeam?.id, game.awayTeam?.id].includes(winner.id);
    return (
      <div className="flex flex-col gap-1">
        <BaseGameCard
          game={game}
          keepOrder
          undecidedLabels={undecidedLabels}
          selectedTeamId={winner.id}
          status={getPickStatus(game, winner.id, eliminated)}
          forceIncorrectPick={!game.isComplete && eliminated.includes(winner.id)}
        />
        {!shown && <p className="text-base">Your pick, {winner.name}, is not in this game.</p>}
      </div>
    );
  }
  if (onTeamSelect && !undecidedLabels?.home && !undecidedLabels?.away) {
    return <PickableGameCard game={game} selectedTeamId={selectedTeamId} onTeamSelect={onTeamSelect} />;
  }
  return (
    <BaseGameCard
      game={game}
      keepOrder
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
