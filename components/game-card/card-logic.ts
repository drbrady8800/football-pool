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
  if (forceIncorrectPick && (selectedTeamId ? teamId === selectedTeamId : isLeft)) return 'forced-incorrect';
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

// True when a pick's team is not one of the teams shown on the card.
export const pickNotShown = (shownSideIds: (string | null)[], pickedTeamId: string) => !shownSideIds.includes(pickedTeamId);

// Scores show once the game is final, or while/after play when both scores exist
// (the sync can mark liveStatus completed a moment before isComplete).
export function shouldShowScore(game: Pick<GameWithTeams, 'isComplete' | 'liveStatus' | 'homeTeamScore' | 'awayTeamScore'>) {
  if (game.isComplete) return true;
  return (game.liveStatus === 'in_progress' || game.liveStatus === 'completed') && game.homeTeamScore != null && game.awayTeamScore != null;
}

// A pending pick that can no longer score, and the words that say so next to the card's red X.
export const outLabel = (pointValue: number) => `Out, ${pointValue} ${pointValue === 1 ? 'pt' : 'pts'} lost`;
export const opponentOutLabel = (opponentName: string) => `${opponentName} is out. Your pick can still win.`;
