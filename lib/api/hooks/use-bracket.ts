import { useQuery } from "@tanstack/react-query";

import { getBracket, type BracketResult } from "@/lib/api/bracket";
import { queryKeys } from "@/lib/api/query-keys";

export function useSeasonBracket(season: number) {
  return useQuery<BracketResult>({
    queryKey: queryKeys.bracket(season),
    queryFn: () => getBracket(season),
    enabled: !!season
  });
}
