import type { ScoringGame } from "@/lib/scoring";

export type PickState = "alive" | "dead" | "correct" | "incorrect" | "undecided";
export type PickGame = Pick<ScoringGame, "id" | "gameDate" | "isComplete" | "winningTeamId" | "cfpSlot">;
type Sortable = { game: PickGame; winningTeamId: string };

export function getPickState(game: PickGame, pickedTeamId: string, eliminatedTeamIds: string[]): PickState {
  if (!game.isComplete) {
    return game.cfpSlot !== null && eliminatedTeamIds.includes(pickedTeamId) ? "dead" : "alive";
  }
  if (game.winningTeamId === null) return "undecided";
  return game.winningTeamId === pickedTeamId ? "correct" : "incorrect";
}

const time = (g: PickGame) => new Date(g.gameDate).getTime();
const byDate = (a: Sortable, b: Sortable) => time(a.game) - time(b.game) || a.game.id.localeCompare(b.game.id);

export function groupPicks<T extends Sortable>(picks: T[], eliminatedTeamIds: string[]): { alive: T[]; dead: T[]; finished: T[] } {
  const out = { alive: [] as T[], dead: [] as T[], finished: [] as T[] };
  for (const p of picks) {
    const state = getPickState(p.game, p.winningTeamId, eliminatedTeamIds);
    out[state === "alive" ? "alive" : state === "dead" ? "dead" : "finished"].push(p);
  }
  return { alive: out.alive.toSorted(byDate), dead: out.dead.toSorted(byDate), finished: out.finished.toSorted(byDate) };
}
