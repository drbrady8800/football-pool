import { resolveMatchups, type CfpSlot } from "@/lib/cfp";
import { actualSlotWinners, pruneWinners } from "@/lib/reach";
import { computeStandings, rankByPoints, type ScoringGame, type SeasonScoringData } from "@/lib/scoring";
import type { Standing } from "@/lib/types";

// gameId -> teamId
export type Scenario = { winners: Record<string, string>; finalScore: { home: number; away: number } | null };
export type ProjectedStanding = Standing & {
  rank: number;
  tied: boolean;
  rankNow: number;
  move: number; // > 0 = up
  outlook: "clinched" | "eliminated" | null; // about first place
};

type Sides = [string | null, string | null];

function slotWinners(data: SeasonScoringData, winners: Record<string, string>): Partial<Record<number, string>> {
  const out: Partial<Record<number, string>> = {};
  for (const g of data.games) {
    if (g.cfpSlot !== null && !g.isComplete && winners[g.id] !== undefined) out[g.cfpSlot] = winners[g.id];
  }
  return out;
}

// Pending games only: the teams each one would have, given the scenario's winners.
export function scenarioMatchups(data: SeasonScoringData, winners: Record<string, string>): Record<string, Sides> {
  const bySlot = data.bracket
    ? resolveMatchups(data.bracket, { ...actualSlotWinners(data.games), ...slotWinners(data, winners) })
    : null;
  const out: Record<string, Sides> = {};
  for (const g of data.games) {
    if (g.isComplete) continue;
    const sides = g.cfpSlot !== null && bySlot ? bySlot[g.cfpSlot as CfpSlot] : undefined;
    out[g.id] = sides ?? [g.homeTeamId, g.awayTeamId];
  }
  return out;
}

export function pruneScenario(
  data: SeasonScoringData,
  scenario: Scenario
): { scenario: Scenario; removed: { gameId: string; teamId: string }[] } {
  const gameById = new Map(data.games.map((g) => [g.id, g]));
  const removed: { gameId: string; teamId: string }[] = [];
  const kept: Record<string, string> = {};
  for (const [gameId, teamId] of Object.entries(scenario.winners)) {
    const g = gameById.get(gameId);
    if (!g || g.isComplete) removed.push({ gameId, teamId });
    else kept[gameId] = teamId;
  }

  const slotted = data.bracket ? data.games.filter((g) => g.cfpSlot !== null && kept[g.id] !== undefined) : [];
  if (data.bracket && slotted.length > 0) {
    const pruned = pruneWinners(data.bracket, { ...actualSlotWinners(data.games), ...slotWinners(data, kept) });
    for (const g of slotted) {
      if (pruned.winners[g.cfpSlot!] !== kept[g.id]) {
        removed.push({ gameId: g.id, teamId: kept[g.id] });
        delete kept[g.id];
      }
    }
  }

  // Bowls (and slotted games with no bracket) must be one of their own two teams.
  for (const [gameId, teamId] of Object.entries(kept)) {
    const g = gameById.get(gameId)!;
    if (data.bracket && g.cfpSlot !== null) continue;
    if (teamId !== g.homeTeamId && teamId !== g.awayTeamId) {
      removed.push({ gameId, teamId });
      delete kept[gameId];
    }
  }
  return { scenario: { winners: kept, finalScore: scenario.finalScore }, removed };
}

export function applyScenario(data: SeasonScoringData, scenario: Scenario): SeasonScoringData {
  const { winners, finalScore } = pruneScenario(data, scenario).scenario;
  const matchups = scenarioMatchups(data, winners);
  const games: ScoringGame[] = data.games.map((g) => {
    if (g.isComplete) return g;
    const [home, away] = matchups[g.id];
    const winner = winners[g.id];
    if (winner === undefined) return { ...g, homeTeamId: home, awayTeamId: away };
    const withScore = g.cfpSlot === 11 && finalScore !== null;
    return {
      ...g,
      homeTeamId: home,
      awayTeamId: away,
      isComplete: true,
      winningTeamId: winner,
      homeTeamScore: withScore ? finalScore.home : null,
      awayTeamScore: withScore ? finalScore.away : null
    };
  });
  const picks = data.picks.map((p) => {
    const winner = winners[p.gameId];
    if (winner === undefined) return p;
    const g = data.games.find((x) => x.id === p.gameId)!;
    return { ...p, pointsEarned: p.winningTeamId === winner ? g.pointValue : 0 };
  });
  return { ...data, games, picks };
}

export function projectStandings(data: SeasonScoringData, scenario: Scenario): ProjectedStanding[] {
  const now = rankByPoints(computeStandings(data));
  const projected = computeStandings(applyScenario(data, scenario));
  const ranks = rankByPoints(projected);
  return projected.map((s) => {
    const others = projected.filter((o) => o.userId !== s.userId);
    const clinched = others.length > 0 && others.every((o) => s.points > (o.maxPoints ?? o.points));
    const eliminated = others.some((o) => (s.maxPoints ?? s.points) < o.points);
    const { rank, tied } = ranks[s.userId];
    const rankNow = now[s.userId]?.rank ?? rank;
    return { ...s, rank, tied, rankNow, move: rankNow - rank, outlook: clinched ? "clinched" : eliminated ? "eliminated" : null };
  });
}

export function encodeScenario(s: Scenario): URLSearchParams {
  const params = new URLSearchParams();
  const entries = Object.entries(s.winners);
  if (entries.length > 0) params.set("w", entries.map(([g, t]) => `${g}.${t}`).join("_"));
  if (s.finalScore) params.set("fs", `${s.finalScore.home}-${s.finalScore.away}`);
  return params;
}

// Drops malformed parts and game ids not in data. Does not prune.
export function decodeScenario(params: URLSearchParams, data: SeasonScoringData): Scenario {
  const ids = new Set(data.games.map((g) => g.id));
  const winners: Record<string, string> = {};
  for (const part of (params.get("w") ?? "").split("_")) {
    const dot = part.indexOf(".");
    if (dot <= 0 || dot === part.length - 1) continue;
    const gameId = part.slice(0, dot);
    if (ids.has(gameId)) winners[gameId] = part.slice(dot + 1);
  }
  const fs = /^(\d+)-(\d+)$/.exec(params.get("fs") ?? "");
  return { winners, finalScore: fs ? { home: Number(fs[1]), away: Number(fs[2]) } : null };
}
