"use client";

import { memo } from "react";

import { PickGameCard } from "@/components/picks/pick-game-card";
import type { GameWithTeams } from "@/db/types";
import type { ReachContext } from "@/lib/reach";
import type { StoredPick } from "@/lib/pick-sheet";

type Props = {
  games: GameWithTeams[];
  picks: StoredPick[];
  locked: boolean;
  reach: ReachContext;
  onPick: (gameId: string, teamId: string) => void;
};

// One full-width card per row at every width (owner, 2026-12-07).
export const GRID = "grid grid-cols-1 gap-6";

// The pick-card for one game: tapping a team saves it; after the lock it shows the pick instead.
type CardProps = { game: GameWithTeams; pick?: StoredPick; locked: boolean; reach: ReachContext; onPick: (gameId: string, teamId: string) => void };

// A pick re-renders only the card whose pick changed, not every card on the sheet.
const samePick = (a: CardProps, b: CardProps) =>
  a.game === b.game && a.locked === b.locked && a.reach === b.reach && a.onPick === b.onPick &&
  a.pick?.winningTeamId === b.pick?.winningTeamId && a.pick?.losingTeamId === b.pick?.losingTeamId;

export const PickCard = memo(function PickCard({ game, pick, locked, reach, onPick }: CardProps) {
  const winner = pick ? [game.homeTeam, game.awayTeam].find((t) => t?.id === pick.winningTeamId) : undefined;
  return (
    <div id={`game-${game.id}`} data-picked={pick ? "yes" : "no"} className="w-full min-w-0">
      <PickGameCard
        game={game}
        selectedTeamId={pick?.winningTeamId}
        onTeamSelect={locked ? undefined : (teamId) => onPick(game.id, teamId)}
        locked={locked && winner ? { winner, loser: [game.homeTeam, game.awayTeam].find((t) => t && t.id === pick?.losingTeamId) ?? undefined, reach } : null}
      />
      {locked && !pick && <p className="pt-1 text-base text-muted-foreground">No pick</p>}
    </div>
  );
}, samePick);

export function BowlPicks({ games, picks, locked, reach, onPick }: Props) {
  const byGame = new Map(picks.map((p) => [p.gameId, p]));
  return (
    <section aria-labelledby="bowl-games" className="flex flex-col gap-3">
      <h2 id="bowl-games" className="font-display text-2xl">Bowl games</h2>
      <div className={GRID}>
        {games.map((g) => (
          <PickCard key={g.id} game={g} pick={byGame.get(g.id)} locked={locked} reach={reach} onPick={onPick} />
        ))}
      </div>
    </section>
  );
}
