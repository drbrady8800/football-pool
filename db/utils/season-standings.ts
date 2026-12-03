import { unstable_cache } from "next/cache";

import { CHAMPIONSHIP_SLOT } from "@/lib/cfp";
import { computeStandings } from "@/lib/scoring";
import { loadSeasonScoringData } from "@/db/utils/load-season";

export type SeasonStandings = {
  started: boolean;
  finished: boolean;
  standings: { userId: string; points: number; predictionPoints: number; maxPoints: number | null }[];
};

export const seasonTag = (season: number): string => `standings-${season}`;

async function computeSeasonStandings(season: number): Promise<SeasonStandings> {
  const data = await loadSeasonScoringData(season);
  const standings = computeStandings(data);
  const finished = data.games.some((g) => g.cfpSlot === CHAMPIONSHIP_SLOT && g.isComplete);
  return {
    started: data.games.some((g) => g.isComplete),
    finished,
    standings: standings.map((s) => ({
      userId: s.userId,
      points: s.points,
      predictionPoints: s.predictionPoints,
      maxPoints: finished ? null : (s.maxPoints ?? null)
    }))
  };
}

// Tagged so a route that changes results can expire it; 300s covers changes made outside the app.
export function getSeasonStandings(season: number): Promise<SeasonStandings> {
  return unstable_cache(() => computeSeasonStandings(season), ["season-standings", String(season)], {
    tags: [seasonTag(season)],
    revalidate: 300
  })();
}
