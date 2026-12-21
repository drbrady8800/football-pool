import { CHAMPIONSHIP_SLOT, type BracketSlot } from "@/lib/cfp";
import { actualSlotWinners, canWinSlot, possibleEntrants, type ReachContext } from "@/lib/reach";
import type { Prediction, Standing } from "@/lib/types";

export type ScoringUser = { id: string; name: string; isHidden?: boolean };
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
  cfpSlot: number | null;
  pointValue: number;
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
  bracket?: BracketSlot[] | null; // team ids; absent or null = elimination rule
};
export type TiebreakResult = { points: number; difference: number };
// gameId -> teamId
export type Hypothetical = { winners: Record<string, string>; totalScore?: number };

export const TIEBREAK_MAX_POINTS = 4;
export const NO_PREDICTION_DIFFERENCE = 100;

const CUTOFF_GRACE_MS = 1000;

export function getEliminatedTeamIds(games: ScoringGame[]): string[] {
  const eliminated: string[] = [];
  for (const g of games) {
    if (!g.isComplete || g.cfpSlot === null || g.winningTeamId === null) continue;
    if (g.homeTeamId !== null && g.homeTeamId !== g.winningTeamId) eliminated.push(g.homeTeamId);
    if (g.awayTeamId !== null && g.awayTeamId !== g.winningTeamId) eliminated.push(g.awayTeamId);
  }
  return eliminated;
}

export function getChampionshipTotal(games: ScoringGame[]): number | null {
  const g = games.find((x) => x.cfpSlot === CHAMPIONSHIP_SLOT);
  if (!g || !g.isComplete || g.homeTeamScore === null || g.awayTeamScore === null) return null;
  return g.homeTeamScore + g.awayTeamScore;
}

export function reachContext(games: ScoringGame[], bracket: BracketSlot[] | null): ReachContext {
  return {
    eliminatedTeamIds: getEliminatedTeamIds(games),
    possible: bracket ? possibleEntrants(bracket, actualSlotWinners(games)) : null
  };
}

// "Closest to the real total" is decided among visible players only. A hidden player never moves
// anyone's points: it is scored against the visible baseline, earning the top points when it is as
// close as the closest visible guess or closer, and the 5/10 bands otherwise. So every visible
// player's tiebreak points are the same whether or not the viewer may see the hidden player.
export function getTiebreakResults(
  predictions: Prediction[],
  actualTotal: number,
  hiddenUserIds: ReadonlySet<string> = new Set()
): Record<string, TiebreakResult> {
  const withDiff = predictions.map((p) => ({
    userId: p.userId,
    difference: Math.abs((Number(p.score) || 0) - actualTotal)
  }));
  // Ascending by difference: when a user has several guesses, the worst one is applied last and wins.
  const ordered = [...withDiff].sort((a, b) => a.difference - b.difference);
  const visibleClosest = ordered.find((p) => !hiddenUserIds.has(p.userId))?.difference ?? Infinity;
  const results: Record<string, TiebreakResult> = {};
  for (const { userId, difference } of ordered) {
    let points = 0;
    const isClosest = hiddenUserIds.has(userId) ? difference <= visibleClosest : difference === visibleClosest;
    if (isClosest) points = TIEBREAK_MAX_POINTS;
    else if (difference <= 5) points = 3;
    else if (difference <= 10) points = 2;
    results[userId] = { points, difference };
  }
  return results;
}

export function hiddenUserIds(users: ScoringUser[]): Set<string> {
  return new Set(users.filter((u) => u.isHidden === true).map((u) => u.id));
}

export function getMaxPoints(args: {
  currentPoints: number;
  pendingPicks: { winningTeamId: string; pointValue: number; cfpSlot: number | null }[];
  reach: ReachContext;
  tiebreakOpen: boolean;
}): number {
  const { currentPoints, pendingPicks, reach, tiebreakOpen } = args;
  let max = currentPoints;
  if (tiebreakOpen) max += TIEBREAK_MAX_POINTS;
  for (const p of pendingPicks) {
    const alive =
      p.cfpSlot === null ? !reach.eliminatedTeamIds.includes(p.winningTeamId) : canWinSlot(reach, p.winningTeamId, p.cfpSlot);
    if (alive) max += p.pointValue;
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

  const reach = reachContext(games, data.bracket ?? null);
  const finalTotalKnown = getChampionshipTotal(games) !== null;
  const guessers = new Set(scorePredictions.map((p) => p.userId));
  const tiebreakTotal = hypothetical?.totalScore ?? getChampionshipTotal(games);
  const hiddenIds = hiddenUserIds(users);
  const tiebreak = tiebreakTotal === null ? {} : getTiebreakResults(scorePredictions, tiebreakTotal, hiddenIds);

  const standings: Standing[] = [];
  for (const user of users) {
    const userPicks = picks.filter((p) => p.userId === user.id && gameById.has(p.gameId));
    if (userPicks.length === 0) continue;
    const countedPicks = userPicks.filter((p) => countedIds.has(p.gameId));

    let points = countedPicks.reduce((sum, p) => sum + (Number(p.pointsEarned) || 0), 0);
    let totalPicks = countedPicks.length;

    if (hypothetical) {
      for (const [gameId, teamId] of Object.entries(hypothetical.winners)) {
        const g = gameById.get(gameId);
        if (!g || g.isComplete) continue;
        const userPick = userPicks.find((p) => p.gameId === gameId);
        if (!userPick) continue;
        totalPicks += 1;
        if (userPick.winningTeamId === teamId) points += g.pointValue;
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
      predictionDifference: tiebreak[user.id]?.difference ?? NO_PREDICTION_DIFFERENCE,
      predictedTotal: scorePredictions.find((p) => p.userId === user.id)?.score ?? null,
      // Only ever present for a viewer who may see hidden players: everyone else never receives the row.
      ...(user.isHidden ? { isHidden: true } : {})
    };
    if (!hypothetical) {
      standing.maxPoints = getMaxPoints({
        currentPoints: points,
        pendingPicks: userPicks
          .filter((p) => pendingById.has(p.gameId))
          .map((p) => {
            const g = pendingById.get(p.gameId)!;
            return { winningTeamId: p.winningTeamId, pointValue: g.pointValue, cfpSlot: g.cfpSlot };
          }),
        reach,
        tiebreakOpen: !finalTotalKnown && guessers.has(user.id)
      });
    }
    standings.push(standing);
  }
  return standings.sort(compareStandings);
}

// Equal points share a rank and the next rank is skipped (1, 2, 2, 4). The tiebreaker orders but never splits a rank.
export function rankByPoints(
  standings: { userId: string; points: number }[]
): Record<string, { rank: number; tied: boolean }> {
  const sorted = [...standings].sort((a, b) => b.points - a.points);
  const result: Record<string, { rank: number; tied: boolean }> = {};
  sorted.forEach((s) => {
    const first = sorted.findIndex((x) => x.points === s.points);
    const tied = sorted.filter((x) => x.points === s.points).length > 1;
    result[s.userId] = { rank: first + 1, tied };
  });
  return result;
}

export function formatOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th";
  return `${n}${suffix}`;
}

// The finish line in parts, so a view can mark the ordinal: "Tied " + "3rd" + " of 34".
export function finishParts(rank: number, tied: boolean, players: number): { prefix: string; ordinal: string; suffix: string } {
  return { prefix: tied ? "Tied " : "", ordinal: formatOrdinal(rank), suffix: ` of ${players}` };
}

export type TimelineRow = { gameId: string; gameDate: string; isCfp: boolean; points: Record<string, number> };
export const TIEBREAK_ROW_ID = "tiebreak";

// Running season total per player after each finished game, one row per game.
// Players are anyone with a pick on a finished game; they are on every row.
export function computeTimeline(data: SeasonScoringData): TimelineRow[] {
  const picksByGame = new Map<string, ScoringPick[]>();
  for (const p of data.picks) picksByGame.set(p.gameId, [...(picksByGame.get(p.gameId) ?? []), p]);
  const finished = data.games
    .filter((g) => g.isComplete && picksByGame.has(g.id))
    .toSorted((a, b) => time(a.gameDate) - time(b.gameDate) || a.id.localeCompare(b.id));
  const players = new Set(finished.flatMap((g) => picksByGame.get(g.id)!.map((p) => p.userId)));
  const known = new Set(data.users.map((u) => u.id));

  const totals: Record<string, number> = {};
  for (const id of players) if (known.has(id)) totals[id] = 0;
  const rows: TimelineRow[] = finished.map((g) => {
    for (const p of picksByGame.get(g.id)!) if (p.userId in totals) totals[p.userId] += Number(p.pointsEarned) || 0;
    return { gameId: g.id, gameDate: new Date(g.gameDate).toISOString(), isCfp: g.cfpSlot !== null, points: { ...totals } };
  });

  const total = getChampionshipTotal(data.games);
  const last = rows.at(-1);
  const final = data.games.find((g) => g.cfpSlot === CHAMPIONSHIP_SLOT);
  if (total !== null && last && final) {
    const tiebreak = getTiebreakResults(data.scorePredictions, total, hiddenUserIds(data.users));
    if (Object.keys(totals).some((id) => id in tiebreak)) {
      const points: Record<string, number> = {};
      for (const id of Object.keys(totals)) points[id] = last.points[id] + (tiebreak[id]?.points ?? 0);
      rows.push({ gameId: TIEBREAK_ROW_ID, gameDate: new Date(final.gameDate).toISOString(), isCfp: true, points });
    }
  }
  return rows;
}
