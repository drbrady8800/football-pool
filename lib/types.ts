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
