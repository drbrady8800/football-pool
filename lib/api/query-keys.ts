import { type QueryClient } from "@tanstack/react-query";

export const queryKeys = {
  games: {
    list: (season: number) => ["games", season] as const,
    detail: (season: number, gameId: string) => ["games", season, gameId] as const
  },
  picks: {
    all: (season: number) => ["picks", season] as const,
    list: (season: number, filters: { gameId?: string; userId?: string }) =>
      ["picks", season, filters] as const,
    me: (season: number) => ["picks", season, "me"] as const
  },
  standings: {
    list: (season: number, numGames?: number) =>
      ["standings", season, "list", numGames ?? null] as const,
    chart: (season: number) => ["standings", season, "chart"] as const,
    hypothetical: (season: number, winners: Record<string, string>, totalScore?: number) =>
      ["standings", season, "hypothetical", winners, totalScore ?? null] as const
  },
  bracket: (season: number) => ["bracket", season] as const,
  scoreboard: (season: number) => ["scoreboard", season] as const,
  scoring: {
    season: (season: number) => ["scoring", season] as const
  },
  adminUsers: {
    list: () => ["admin-users"] as const
  },
  users: {
    list: (season: number) => ["users", "list", season] as const,
    detail: (userId: string) => ["users", userId] as const,
    history: (userId: string) => ["users", userId, "history"] as const
  }
};

// Everything a finished game changes: games, picks, standings, scoring and player pages.
export async function invalidateSeasonResults(client: QueryClient, season: number): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.games.list(season) }),
    client.invalidateQueries({ queryKey: queryKeys.picks.all(season) }),
    client.invalidateQueries({ queryKey: ["standings", season] }),
    client.invalidateQueries({ queryKey: queryKeys.scoring.season(season) }),
    client.invalidateQueries({ queryKey: queryKeys.bracket(season) }),
    client.invalidateQueries({ queryKey: ["users"] })
  ]);
}

export async function invalidateSeason(client: QueryClient, season: number): Promise<void> {
  await Promise.all([
    invalidateSeasonResults(client, season),
    client.invalidateQueries({ queryKey: queryKeys.scoreboard(season) }),
    client.invalidateQueries({ queryKey: queryKeys.adminUsers.list() }),
    client.invalidateQueries({ queryKey: ["admin-sync-status", season] })
  ]);
}
