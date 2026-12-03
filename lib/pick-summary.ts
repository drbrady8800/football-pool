import type { ScoringGame, SeasonScoringData } from "@/lib/scoring";

export type TeamShare = { teamId: string; count: number; share: number }; // share 0..1
export type GameSummary = { gameId: string; pickers: number; teams: TeamShare[] }; // count desc, then teamId

export function summarizePicks(data: SeasonScoringData): Record<string, GameSummary> {
  const counts = new Map<string, Map<string, number>>();
  for (const p of data.picks) {
    const byTeam = counts.get(p.gameId) ?? new Map<string, number>();
    byTeam.set(p.winningTeamId, (byTeam.get(p.winningTeamId) ?? 0) + 1);
    counts.set(p.gameId, byTeam);
  }
  const out: Record<string, GameSummary> = {};
  for (const [gameId, byTeam] of counts) {
    const pickers = [...byTeam.values()].reduce((a, b) => a + b, 0);
    const teams = [...byTeam].map(([teamId, count]) => ({ teamId, count, share: count / pickers }));
    teams.sort((a, b) => b.count - a.count || (a.teamId < b.teamId ? -1 : a.teamId > b.teamId ? 1 : 0));
    out[gameId] = { gameId, pickers, teams };
  }
  return out;
}

// Pick counts for a card's split bar: the two teams in the row, and picks naming anyone else.
export function cardSplit(
  summary: GameSummary | undefined,
  homeId: string | null,
  awayId: string | null
): { home: number; away: number; other: number; pickers: number } {
  if (!summary) return { home: 0, away: 0, other: 0, pickers: 0 };
  const count = (id: string | null) => (id === null ? 0 : (summary.teams.find((t) => t.teamId === id)?.count ?? 0));
  const home = count(homeId);
  const away = count(awayId);
  return { home, away, other: summary.pickers - home - away, pickers: summary.pickers };
}

export type Highlights = {
  locks: { gameId: string; teamId: string; share: number }[];
  againstTheCrowd: { gameId: string; teamId: string; userIds: string[]; share: number }[];
  upsets: { gameId: string; teamId: string; count: number; pickers: number; share: number }[];
};

const MAX_ITEMS = 5;
const LOCK_MIN_PICKERS = 5;
const LOCK_SHARE = 0.8;
const CROWD_SHARE = 0.2;
const UPSET_SHARE = 0.5;

export function pickHighlights(data: SeasonScoringData, summaries: Record<string, GameSummary>): Highlights {
  const at = (g: ScoringGame) => new Date(g.gameDate).getTime();
  const locks: (Highlights["locks"][number] & { at: number })[] = [];
  const against: (Highlights["againstTheCrowd"][number] & { at: number })[] = [];
  const upsets: (Highlights["upsets"][number] & { at: number })[] = [];

  for (const g of data.games) {
    const summary = summaries[g.id];
    if (!summary || summary.pickers === 0) continue;
    if (!g.isComplete) {
      const top = summary.teams[0];
      if (summary.pickers >= LOCK_MIN_PICKERS && top.share >= LOCK_SHARE) {
        locks.push({ gameId: g.id, teamId: top.teamId, share: top.share, at: at(g) });
      }
      for (const t of summary.teams) {
        if (t.share > CROWD_SHARE) continue;
        const userIds = data.picks.filter((p) => p.gameId === g.id && p.winningTeamId === t.teamId).map((p) => p.userId);
        against.push({ gameId: g.id, teamId: t.teamId, userIds, share: t.share, at: at(g) });
      }
    } else if (g.winningTeamId !== null) {
      const share = summary.teams.find((t) => t.teamId === g.winningTeamId)?.share ?? 0;
      if (share < UPSET_SHARE) {
        const count = summary.teams.find((t) => t.teamId === g.winningTeamId)?.count ?? 0;
        upsets.push({ gameId: g.id, teamId: g.winningTeamId, count, pickers: summary.pickers, share, at: at(g) });
      }
    }
  }

  const strip = <T extends { at: number }>({ at: _, ...rest }: T) => rest;
  return {
    locks: locks.sort((a, b) => b.share - a.share || a.at - b.at).slice(0, MAX_ITEMS).map(strip),
    againstTheCrowd: against.sort((a, b) => a.share - b.share || a.at - b.at).slice(0, MAX_ITEMS).map(strip),
    upsets: upsets.sort((a, b) => a.share - b.share || a.at - b.at).slice(0, MAX_ITEMS).map(strip)
  };
}
