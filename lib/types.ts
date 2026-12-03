import type { ScoringPick, SeasonScoringData } from "@/lib/scoring";

export type Standing = {
  userId: string;
  name: string;
  totalPicks: number;
  points: number;
  predictionPoints: number;
  predictionDifference?: number;
  maxPoints?: number;
  predictedTotal?: number | null; // the player's championship total guess
}

export type StandingChartColumn = {
  game: string;
  [key: string]: string | number; // User IDs as keys with their points
};

export type Prediction = {
  userId: string;
  score: number;
};

export type SeasonHistory = {
  season: number;
  points: number;
  rank: number | null;
  tied: boolean;
  players: number;
  maxPoints: number | null;
  predictionPoints: number;
};

export type SeasonPick = ScoringPick & { losingTeamId: string };
export type TeamSummary = { id: string; name: string; abbreviation: string; logoUrl: string; primaryColor: string };
export type SeasonPayload = Omit<SeasonScoringData, "picks"> & {
  season: number;
  locked: boolean;
  lockAt: string | null;
  picks: SeasonPick[];
  teams: TeamSummary[];
};
