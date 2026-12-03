import type { GameWithTeams } from "@/db/types";

// Pure decisions behind the cards, kept apart from the markup so they can be
// tested. teams and winningTeamId can be null at runtime (undecided bracket
// slots, a final the sync has not named a winner for yet).
export type PickStatus = 'correct' | 'incorrect' | 'pending';
type GameResult = Pick<GameWithTeams, 'isComplete' | 'winningTeamId'>;

// A game only has a result once it is final AND a winner is posted.
export const hasResult = (game: GameResult) => game.isComplete && !!game.winningTeamId;

export function getPickStatus(game: GameResult, pickedTeamId: string, eliminatedTeams: string[]): PickStatus {
  if (!hasResult(game)) return eliminatedTeams.includes(pickedTeamId) && !game.isComplete ? 'incorrect' : 'pending';
  return pickedTeamId === game.winningTeamId ? 'correct' : 'incorrect';
}

export type Tint = 'forced-incorrect' | 'selected' | 'white' | 'default' | 'correct' | 'incorrect';

export function getTint(opts: {
  game: GameResult;
  teamId: string;
  isLeft: boolean;
  selectedTeamId?: string;
  selectable: boolean;
  forceIncorrectPick?: boolean;
}): Tint {
  const { game, teamId, isLeft, selectedTeamId, selectable, forceIncorrectPick } = opts;
  if (forceIncorrectPick && isLeft) return 'forced-incorrect';
  if (selectable) return teamId === selectedTeamId ? 'selected' : 'white';
  if (!selectedTeamId) return 'default';
  if (teamId !== selectedTeamId) return 'white';
  if (!hasResult(game)) return 'default';
  return selectedTeamId === game.winningTeamId ? 'correct' : 'incorrect';
}

// Put the picked team on the left, only when it is really in the matchup.
// A pick that is not in the game (a CFP pick whose team never reached it)
// leaves the real matchup in its natural order.
export function orderSides<T extends { id: string }>(home: T, away: T, selectedTeamId: string | undefined, selectable: boolean): [left: T, right: T, swapped: boolean] {
  const swap = !selectable && selectedTeamId !== undefined && away.id === selectedTeamId && home.id !== selectedTeamId;
  return swap ? [away, home, true] : [home, away, false];
}

// True when a pick's team is not in a matchup that is fully known (both sides
// are real, confirmed teams), so it can no longer reach the game.
export const pickNeverReached = (confirmedSideIds: (string | null)[], pickedTeamId: string) =>
  confirmedSideIds.length === 2 && confirmedSideIds.every((id) => id !== null) && !confirmedSideIds.includes(pickedTeamId);
