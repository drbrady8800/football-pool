import { useQuery } from '@tanstack/react-query';
import { getGames, getGameById } from '@/lib/api/games';
import { type GameWithTeams } from '@/db/types';
import { queryKeys } from '@/lib/api/query-keys';
import { getEliminatedTeamIds } from '@/lib/scoring';

export function useGames(year: number) {
  return useQuery<GameWithTeams[]>({
    queryKey: queryKeys.games.list(year),
    queryFn: () => getGames(year),
  });
}

export function useGameById(gameId: string, year: number) {
  return useQuery<GameWithTeams>({
    queryKey: queryKeys.games.detail(year, gameId),
    queryFn: () => getGameById(gameId, year),
    enabled: !!gameId,
  });
}


export function useEliminatedTeams(year: number) {
  return useQuery<GameWithTeams[], Error, string[]>({
    queryKey: queryKeys.games.list(year),
    queryFn: () => getGames(year),
    select: getEliminatedTeamIds,
  });
}
