import { useQuery } from '@tanstack/react-query';
import { getPicks, type PicksResult } from '@/lib/api/picks';
import { queryKeys } from '@/lib/api/query-keys';

interface UsePicksOptions {
  gameId?: string;  
  userId?: string;
  year: number;
  enabled?: boolean;
}

export function usePicks({ gameId, userId, year, enabled = true }: UsePicksOptions) {
  return useQuery<PicksResult>({
    queryKey: queryKeys.picks.list(year, { gameId, userId }),
    queryFn: () => getPicks({ gameId, userId, year }),
    enabled: enabled && !!year,
  });
}
