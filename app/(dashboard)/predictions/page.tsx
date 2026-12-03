"use client"
import React from 'react';
import { useYear } from '@/lib/contexts/year-context';
import { useGames } from '@/lib/api/hooks/use-games';
import { useStandings, useHypotheticalStandings } from '@/lib/api/hooks/use-standings';
import { LockCountdown } from '@/components/lock-countdown';
import { useSeasonBracket } from '@/lib/api/hooks/use-bracket';
import { ApiError } from '@/lib/api/client';
import GameList from '@/components/games-list';
import Leaderboard from '@/components/leaderboard';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function PredictionsPage() {
  const { year } = useYear()
  // Keyed by year so switching seasons resets every selection
  return <PredictionsContent key={year} />
}

function PredictionsContent() {
  const { year } = useYear()
  const { data: games = [], isLoading: gamesLoading } = useGames(year)
  const { data: standings = [], isLoading: standingsLoading } = useStandings(year)
  const picksWindow = useSeasonBracket(year).data?.window
  const [predictions, setPredictions] = React.useState<Record<string, string>>({});
  const [scorePredictions, setScorePredictions] = React.useState<Record<string, { homeScore: number; awayScore: number }>>({});

  // A total score only counts when exactly one game has a score; a missing or NaN side counts as 0
  const scoredGames = Object.values(scorePredictions)
  const totalScore = scoredGames.length === 1
    ? (scoredGames[0].homeScore || 0) + (scoredGames[0].awayScore || 0)
    : undefined

  const hypothetical = useHypotheticalStandings({ season: year, winners: predictions, totalScore })
  const displayedStandings = Object.keys(predictions).length ? hypothetical.data ?? standings : standings

  // Clicking the selected team clears the prediction; any other team replaces it
  const handlePredictionSelect = (gameId: string, teamId: string) => {
    setPredictions(prev => {
      const next = { ...prev };
      if (next[gameId] === teamId) {
        delete next[gameId];
      } else {
        next[gameId] = teamId;
      }
      return next;
    });
  };

  const handleScorePrediction = (gameId: string, scores: { homeScore: number; awayScore: number }) => {
    setScorePredictions(prev => ({
      ...prev,
      [gameId]: scores
    }));
  };
  
  const activeGames = games.filter(game => !game.isComplete);
  const loading = gamesLoading || standingsLoading;
  const initialized = !gamesLoading && !standingsLoading;

  return (
    <div className="container mx-auto px-4">
      {/* Desktop Layout */}
      <div className="flex flex-col-reverse lg:flex-row gap-8">
        <GameList 
          games={activeGames}
          isLoading={loading}
          isInitialized={initialized}
          title="Predictions" 
          predictionMode={true}
          predictions={predictions}
          onPredictionSelect={handlePredictionSelect}
          onScorePrediction={handleScorePrediction}
        />
        <Card className="shrink-0">
          <CardHeader>
            <CardTitle>Predicted Standings</CardTitle>
          </CardHeader>
          <CardContent>
            {hypothetical.error instanceof ApiError && hypothetical.error.code === 'picks_hidden' && (
              <div className="mb-4 space-y-2">
                <p role="alert">Scenarios open when picks lock.</p>
                {picksWindow && <LockCountdown window={picksWindow} />}
              </div>
            )}
            {hypothetical.isError && !(hypothetical.error instanceof ApiError && hypothetical.error.code === 'picks_hidden') && (
              <p role="alert" className="mb-4 text-sm text-red-500">
                {hypothetical.error.message}
              </p>
            )}
            <Leaderboard
              condensed={true}
              standingsOverride={displayedStandings}
              loading={loading}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
