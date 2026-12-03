import type { ScoringGame } from "@/lib/scoring";
import { canWinSlot, pickReach, type ReachContext } from "@/lib/reach";

export type PickState = "alive" | "dead" | "correct" | "incorrect" | "undecided";
export type PickGame = Pick<ScoringGame, "id" | "gameDate" | "isComplete" | "winningTeamId" | "cfpSlot">;
type Sortable = { game: PickGame; winningTeamId: string };

export function getPickState(game: PickGame, pickedTeamId: string, reach: ReachContext | string[]): PickState {
  // A bare list of eliminated team ids is still accepted (the card components pass one).
  const ctx: ReachContext = Array.isArray(reach) ? { eliminatedTeamIds: reach, possible: null } : reach;
  if (!game.isComplete) {
    return game.cfpSlot !== null && !canWinSlot(ctx, pickedTeamId, game.cfpSlot) ? "dead" : "alive";
  }
  if (game.winningTeamId === null) return "undecided";
  return game.winningTeamId === pickedTeamId ? "correct" : "incorrect";
}

// A pending playoff pick that can still win although the team it beats is already out.
export function opponentOut(game: PickGame, pick: { winningTeamId: string; losingTeamId: string }, ctx: ReachContext): boolean {
  return !game.isComplete && game.cfpSlot !== null && pickReach(ctx, game.cfpSlot, pick.winningTeamId, pick.losingTeamId) === "opponent-out";
}

const time = (g: PickGame) => new Date(g.gameDate).getTime();
const byDate = (a: Sortable, b: Sortable) => time(a.game) - time(b.game) || a.game.id.localeCompare(b.game.id);

export function groupPicks<T extends Sortable>(picks: T[], ctx: ReachContext): { alive: T[]; dead: T[]; finished: T[] } {
  const out = { alive: [] as T[], dead: [] as T[], finished: [] as T[] };
  for (const p of picks) {
    const state = getPickState(p.game, p.winningTeamId, ctx);
    out[state === "alive" ? "alive" : state === "dead" ? "dead" : "finished"].push(p);
  }
  return { alive: out.alive.toSorted(byDate), dead: out.dead.toSorted(byDate), finished: out.finished.toSorted(byDate) };
}
