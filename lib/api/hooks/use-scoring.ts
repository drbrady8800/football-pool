import { useQuery } from "@tanstack/react-query";

import { getSeasonScoring } from "@/lib/api/scoring";
import { queryKeys } from "@/lib/api/query-keys";
import { type SeasonPayload } from "@/lib/types";

export function useSeasonScoring(year: number) {
  return useQuery<SeasonPayload>({
    queryKey: queryKeys.scoring.season(year),
    queryFn: () => getSeasonScoring(year),
    enabled: !!year
  });
}
