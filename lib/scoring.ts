import type { Prediction, Standing } from "@/lib/types";

export type ScoringUser = { id: string; name: string };
export type ScoringGame = {
  id: string;
  name: string | null;
  gameDate: Date | string;
  isComplete: boolean;
  homeTeamId: string | null;
  awayTeamId: string | null;
  winningTeamId: string | null;
  homeTeamScore: number | null;
  awayTeamScore: number | null;
};
export type ScoringPick = {
  userId: string;
  gameId: string;
  winningTeamId: string;
  pointsEarned: number | null;
};
export type SeasonScoringData = {
  users: ScoringUser[];
  games: ScoringGame[];
  picks: ScoringPick[];
  scorePredictions: Prediction[];
};
export type TiebreakResult = { points: number; difference: number };
// gameId -> teamId
export type Hypothetical = { winners: Record<string, string>; totalScore?: number };

export const CFP_GAME_COUNT = 11;
export const TIEBREAK_MAX_POINTS = 4;
export const NO_PREDICTION_DIFFERENCE = 100;

const CUTOFF_GRACE_MS = 1000;

export function isCfpGame(name: string | null): boolean {
  return !!name && name.includes("College Football Playoff");
}

export function isChampionshipGame(name: string | null): boolean {
  return !!name && name.includes("National Championship");
}

export function getGamePointValue(name: string | null): number {
  if (!name) return 1;
  if (name.includes("National Championship")) return 4;
  if (name.includes("Semifinal")) return 3;
  if (name.includes("Quarterfinal")) return 2;
  return 1;
}

export function getEliminatedTeamIds(games: ScoringGame[]): string[] {
  const eliminated: string[] = [];
  for (const g of games) {
    if (!g.isComplete || !isCfpGame(g.name) || g.winningTeamId === null) continue;
    if (g.homeTeamId !== null && g.homeTeamId !== g.winningTeamId) eliminated.push(g.homeTeamId);
    if (g.awayTeamId !== null && g.awayTeamId !== g.winningTeamId) eliminated.push(g.awayTeamId);
  }
  return eliminated;
}

export function getChampionshipTotal(games: ScoringGame[]): number | null {
  const g = games.find((x) => isChampionshipGame(x.name));
  if (!g || !g.isComplete) return null;
  return (g.homeTeamScore || 0) + (g.awayTeamScore || 0);
}

export function getTiebreakResults(
  predictions: Prediction[],
  actualTotal: number
): Record<string, TiebreakResult> {
  const withDiff = predictions.map((p) => ({
    userId: p.userId,
    difference: Math.abs((Number(p.score) || 0) - actualTotal)
  }));
  // Ascending by difference: when a user has several guesses, the worst one is applied last and wins.
  const ordered = [...withDiff].sort((a, b) => a.difference - b.difference);
  const closest = ordered[0]?.difference;
  const results: Record<string, TiebreakResult> = {};
  for (const { userId, difference } of ordered) {
    let points = 0;
    if (difference === closest) points = TIEBREAK_MAX_POINTS;
    else if (difference <= 5) points = 3;
    else if (difference <= 10) points = 2;
    results[userId] = { points, difference };
  }
  return results;
}

export function getMaxPoints(args: {
  currentPoints: number;
  pendingPicks: { winningTeamId: string; gameName: string | null }[];
  eliminatedTeamIds: string[];
}): number {
  const { currentPoints, pendingPicks, eliminatedTeamIds } = args;
  let max = currentPoints;
  if (eliminatedTeamIds.length < CFP_GAME_COUNT) max += TIEBREAK_MAX_POINTS;
  for (const p of pendingPicks) {
    if (!eliminatedTeamIds.includes(p.winningTeamId)) max += getGamePointValue(p.gameName);
  }
  return max;
}

export function compareStandings(a: Standing, b: Standing): number {
  if (a.points !== b.points) return b.points - a.points;
  const da = a.predictionDifference ?? NO_PREDICTION_DIFFERENCE;
  const db = b.predictionDifference ?? NO_PREDICTION_DIFFERENCE;
  if (da !== db) return da - db;
  return a.name.localeCompare(b.name);
}

const time = (d: Date | string): number => new Date(d).getTime();

export function computeStandings(
  data: SeasonScoringData,
  options: { numGames?: number; hypothetical?: Hypothetical } = {}
): Standing[] {
  const { hypothetical } = options;
  // Anything that is not a positive number means no limit.
  const numGames =
    typeof options.numGames === "number" && options.numGames > 0 ? options.numGames : undefined;
  const { users, games, picks, scorePredictions } = data;

  const completed = games.filter((g) => g.isComplete);
  let counted: ScoringGame[];
  let pending: ScoringGame[];
  if (numGames === undefined || completed.length === 0) {
    counted = completed;
    pending = games.filter((g) => !g.isComplete);
  } else {
    const firstN = [...completed].sort((a, b) => time(a.gameDate) - time(b.gameDate)).slice(0, numGames);
    const last = firstN[firstN.length - 1];
    const cutoff = last ? time(last.gameDate) + CUTOFF_GRACE_MS : -Infinity;
    counted = completed.filter((g) => time(g.gameDate) <= cutoff);
    pending = games.filter((g) => time(g.gameDate) >= cutoff);
  }
  const countedIds = new Set(counted.map((g) => g.id));
  const pendingById = new Map(pending.map((g) => [g.id, g]));
  const gameById = new Map(games.map((g) => [g.id, g]));

  const eliminatedTeamIds = getEliminatedTeamIds(games);
  const tiebreakTotal = hypothetical?.totalScore ?? getChampionshipTotal(games);
  const tiebreak = tiebreakTotal === null ? {} : getTiebreakResults(scorePredictions, tiebreakTotal);

  const standings: Standing[] = [];
  for (const user of users) {
    const userPicks = picks.filter((p) => p.userId === user.id && gameById.has(p.gameId));
    const countedPicks = userPicks.filter((p) => countedIds.has(p.gameId));
    if (countedPicks.length === 0) continue;

    let points = countedPicks.reduce((sum, p) => sum + (Number(p.pointsEarned) || 0), 0);
    let totalPicks = countedPicks.length;

    if (hypothetical) {
      for (const [gameId, teamId] of Object.entries(hypothetical.winners)) {
        const g = gameById.get(gameId);
        if (!g || g.isComplete) continue;
        const userPick = userPicks.find((p) => p.gameId === gameId);
        if (!userPick) continue;
        totalPicks += 1;
        if (userPick.winningTeamId === teamId) points += getGamePointValue(g.name);
      }
    }

    const predictionPoints = tiebreak[user.id]?.points ?? 0;
    points += predictionPoints;

    const standing: Standing = {
      userId: user.id,
      name: user.name,
      totalPicks,
      points,
      predictionPoints,
      predictionDifference: tiebreak[user.id]?.difference ?? NO_PREDICTION_DIFFERENCE
    };
    if (!hypothetical) {
      standing.maxPoints = getMaxPoints({
        currentPoints: points,
        pendingPicks: userPicks
          .filter((p) => pendingById.has(p.gameId))
          .map((p) => ({ winningTeamId: p.winningTeamId, gameName: pendingById.get(p.gameId)!.name })),
        eliminatedTeamIds
      });
    }
    standings.push(standing);
  }
  return standings.sort(compareStandings);
}
