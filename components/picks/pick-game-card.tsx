"use client";

import { GameCard } from "@/components/game-card";
import type { GameWithTeams, Team } from "@/db/types";
import type { PickState } from "@/lib/pick-state";

// The one place the picks page draws a game. After the old cards are restored, point this at
// PickableGameCard ({ game, selectedTeamId, onTeamSelect }) for the open state and at the old
// player card for the locked state; nothing else on the picks page names a card component.
export type PickGameCardProps = {
  game: GameWithTeams;
  selectedTeamId?: string;
  onTeamSelect?: (teamId: string) => void; // set while picks are open and both teams are known
  locked?: { winner: Team; state: PickState } | null; // set after the lock
};

export function PickGameCard({ game, selectedTeamId, onTeamSelect, locked }: PickGameCardProps) {
  if (locked) return <GameCard game={game} pick={{ winner: locked.winner, state: locked.state, pointsEarned: null }} />;
  if (onTeamSelect) return <GameCard game={game} selection={{ teamId: selectedTeamId, onSelect: onTeamSelect }} />;
  return <GameCard game={game} />;
}
