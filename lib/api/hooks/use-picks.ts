import { useQuery } from '@tanstack/react-query';
import { getPicks } from '@/lib/api/picks';
import { type PickWithGameTeamUser } from '@/db/types';
import { queryKeys } from '@/lib/api/query-keys';

interface UsePicksOptions {
  gameId?: string;  
  userId?: string;
  year: number;
  enabled?: boolean;
}

export function usePicks({ gameId, userId, year, enabled = true }: UsePicksOptions) {
  return useQuery<PickWithGameTeamUser[]>({
    queryKey: queryKeys.picks.list(year, { gameId, userId }),
    queryFn: () => getPicks({ gameId, userId, year }),
    enabled: enabled && !!year,
  });
}
