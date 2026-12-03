"use client";

import type { UseQueryResult } from "@tanstack/react-query";

import type { GameWithTeams } from "@/db/types";
import type { BracketResult } from "@/lib/api/bracket";
import type { useSavePicks } from "@/lib/api/hooks/use-pick-sheet";
import type { StoredPick } from "@/lib/pick-sheet";

export type PlayoffProps = {
  games: GameWithTeams[];
  bracketQuery: UseQueryResult<BracketResult>;
  picks: StoredPick[];
  locked: boolean;
  eliminated: string[];
  save: ReturnType<typeof useSavePicks>;
};

export function PlayoffPicks(_props: PlayoffProps) {
  return (
    <section aria-labelledby="the-playoff" className="flex flex-col gap-3">
      <h2 id="the-playoff" className="font-display text-2xl">The playoff</h2>
      <p className="text-base">The playoff games show up here once the bracket is announced.</p>
    </section>
  );
}
