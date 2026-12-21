import { CHAMPIONSHIP_SLOT } from "@/lib/cfp";
import { displayStatus, formatLiveStatus, isInLiveWindow, LIVE_WINDOW_AFTER_MS, LIVE_WINDOW_BEFORE_MS } from "@/lib/live";
import { computeStandings, rankByPoints, type ScoringGame, type SeasonScoringData } from "@/lib/scoring";

export type ScoreboardTeam = {
  id: string | null;
  name: string;
  abbreviation: string;
  color: string | null;
  logo: string | null;
  score: number | null;
};
export type ScoreboardGame = {
  id: string;
  name: string | null;
  cfpSlot: number | null;
  pointValue: number;
  kickoff: string;
  status: "upcoming" | "live" | "final";
  statusLabel: string;
  home: ScoreboardTeam;
  away: ScoreboardTeam;
  picks: { total: number; home: number; away: number } | null;
};
export type ProjectedRow = { userId: string; name: string; points: number; rank: number; tied: boolean; move: number; isHidden?: boolean };
export type ScoreboardSnapshot = {
  season: number;
  games: ScoreboardGame[];
  ifEndsNow: ProjectedRow[] | null;
  pollAfterMs: number | null;
};
export type Scoreboard = ScoreboardSnapshot & { updatedAt: string | null };

export type TeamLike = { id: string; name: string; abbreviation: string; primaryColor: string; logoUrl: string };
export type GameWithTeams = ScoringGame & { homeTeam: TeamLike | null; awayTeam: TeamLike | null };

export const UPCOMING_WINDOW_MS = 60 * 60_000;
export const LIVE_POLL_MS = 30_000;
const MIN_POLL_MS = 60_000;
const HOUR_MS = 3_600_000;

const kickoffMs = (g: ScoringGame): number => new Date(g.gameDate).getTime();

// Live by kickoff, then upcoming within the hour by kickoff, then recent finals newest first.
export function selectScoreboardGames<T extends ScoringGame>(games: T[], now: Date): T[] {
  const t = now.getTime();
  const byStatus = (status: string) => games.filter((g) => displayStatus(g, now) === status);
  const live = byStatus("live").sort((a, b) => kickoffMs(a) - kickoffMs(b));
  const upcoming = byStatus("upcoming")
    .filter((g) => kickoffMs(g) > t && kickoffMs(g) <= t + UPCOMING_WINDOW_MS)
    .sort((a, b) => kickoffMs(a) - kickoffMs(b));
  const final = byStatus("final")
    .filter((g) => kickoffMs(g) >= t - LIVE_WINDOW_AFTER_MS)
    .sort((a, b) => kickoffMs(b) - kickoffMs(a));
  return [...live, ...upcoming, ...final];
}

function toTeam(team: TeamLike | null, score: number | null): ScoreboardTeam {
  return {
    id: team?.id ?? null,
    name: team?.name ?? "TBD",
    abbreviation: team?.abbreviation ?? "TBD",
    color: team?.primaryColor ?? null,
    logo: team?.logoUrl ?? null,
    score
  };
}

function pollAfter(games: ScoringGame[], now: Date): number | null {
  if (games.some((g) => isInLiveWindow(g, now))) return LIVE_POLL_MS;
  const t = now.getTime();
  const next = games
    .filter((g) => !g.isComplete && kickoffMs(g) > t)
    .map(kickoffMs)
    .sort((a, b) => a - b)[0];
  if (next === undefined) return null;
  const wait = next - t - LIVE_WINDOW_BEFORE_MS;
  return wait < HOUR_MS ? Math.max(wait, MIN_POLL_MS) : null;
}

function projectStandings(
  liveGames: GameWithTeams[],
  scoring: SeasonScoringData
): ProjectedRow[] | null {
  const winners: Record<string, string> = {};
  let totalScore: number | undefined;
  for (const g of liveGames) {
    const { homeTeamScore: h, awayTeamScore: a } = g;
    if (h === null || a === null) continue;
    if (g.cfpSlot === CHAMPIONSHIP_SLOT) totalScore = h + a;
    if (h === a) continue;
    const leader = h > a ? g.homeTeam?.id : g.awayTeam?.id;
    if (leader) winners[g.id] = leader;
  }
  if (Object.keys(winners).length === 0) return null;

  const current = rankByPoints(computeStandings(scoring));
  const projected = computeStandings(scoring, { hypothetical: { winners, totalScore } });
  const ranks = rankByPoints(projected);
  return projected.map((s) => ({
    userId: s.userId,
    name: s.name,
    points: s.points,
    rank: ranks[s.userId].rank,
    tied: ranks[s.userId].tied,
    move: (current[s.userId]?.rank ?? ranks[s.userId].rank) - ranks[s.userId].rank,
    ...(s.isHidden ? { isHidden: true } : {})
  }));
}

export function buildScoreboard(input: {
  season: number;
  now: Date;
  games: GameWithTeams[];
  pickCounts: Record<string, Record<string, number>>;
  scoring: SeasonScoringData;
}): ScoreboardSnapshot {
  const { season, now, games, pickCounts, scoring } = input;
  const selected = selectScoreboardGames(games, now);
  const rows: ScoreboardGame[] = selected.map((g) => {
    const counts = pickCounts[g.id] ?? {};
    const home = g.homeTeam ? (counts[g.homeTeam.id] ?? 0) : 0;
    const away = g.awayTeam ? (counts[g.awayTeam.id] ?? 0) : 0;
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    return {
      id: g.id,
      name: g.name,
      cfpSlot: g.cfpSlot,
      pointValue: g.pointValue,
      kickoff: new Date(g.gameDate).toISOString(),
      status: displayStatus(g, now),
      statusLabel: formatLiveStatus(g, now),
      home: toTeam(g.homeTeam, g.homeTeamScore),
      away: toTeam(g.awayTeam, g.awayTeamScore),
      // Others' picks stay hidden until kickoff.
      picks: now.getTime() >= kickoffMs(g) ? { total, home, away } : null
    };
  });
  const liveGames = selected.filter((g) => displayStatus(g, now) === "live");
  return {
    season,
    games: rows,
    ifEndsNow: projectStandings(liveGames, scoring),
    pollAfterMs: pollAfter(games, now)
  };
}
