"use client";

import { GameCard } from "@/components/game-card";
import type { GameWithTeams } from "@/db/types";
import type { StoredPick } from "@/lib/pick-sheet";
import { getPickState } from "@/lib/pick-state";

type Props = {
  games: GameWithTeams[];
  picks: StoredPick[];
  locked: boolean;
  eliminated: string[];
  onPick: (gameId: string, teamId: string) => void;
};

export const GRID = "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 easy:grid-cols-1";

// The pick-card for one game: tapping a team saves it; after the lock it shows the pick instead.
export function PickCard({
  game, pick, locked, eliminated, onPick
}: { game: GameWithTeams; pick?: StoredPick; locked: boolean; eliminated: string[]; onPick: (gameId: string, teamId: string) => void }) {
  const winner = pick ? [game.homeTeam, game.awayTeam].find((t) => t?.id === pick.winningTeamId) : undefined;
  return (
    <div id={`game-${game.id}`} data-picked={pick ? "yes" : "no"} className="min-w-0">
      {locked ? (
        <GameCard
          game={game}
          pick={winner ? { winner, state: getPickState(game, winner.id, eliminated), pointsEarned: null } : undefined}
        />
      ) : (
        <GameCard game={game} selection={{ teamId: pick?.winningTeamId, onSelect: (teamId) => onPick(game.id, teamId) }} />
      )}
      {locked && !pick && <p className="pt-1 text-xs text-muted-foreground">No pick</p>}
    </div>
  );
}

export function BowlPicks({ games, picks, locked, eliminated, onPick }: Props) {
  const byGame = new Map(picks.map((p) => [p.gameId, p]));
  return (
    <section aria-labelledby="bowl-games" className="flex flex-col gap-3">
      <h2 id="bowl-games" className="font-display text-2xl">Bowl games</h2>
      <div className={GRID}>
        {games.map((g) => (
          <PickCard key={g.id} game={g} pick={byGame.get(g.id)} locked={locked} eliminated={eliminated} onPick={onPick} />
        ))}
      </div>
    </section>
  );
}
