import type { ScoringPick, SeasonScoringData, TimelineRow } from "@/lib/scoring";

export type Standing = {
  userId: string;
  name: string;
  totalPicks: number;
  points: number;
  predictionPoints: number;
  predictionDifference?: number;
  maxPoints?: number;
  predictedTotal?: number | null; // the player's championship total guess
  isHidden?: boolean; // a hidden player, sent only to viewers allowed to see them
}

export type StandingChartRow = TimelineRow & { game: string }; // game: "ABBR vs ABBR" or "Tie Breaker"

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
