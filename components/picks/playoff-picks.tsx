"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";

import { ClearedNotice } from "@/components/picks/cleared-notice";
import { GRID } from "@/components/picks/bowl-picks";
import { GameCardSkeleton } from "@/components/game-card";
import { PickGameCard } from "@/components/picks/pick-game-card";
import { Button } from "@/components/ui/button";
import type { GameWithTeams } from "@/db/types";
import type { BracketResult } from "@/lib/api/bracket";
import type { useSavePicks } from "@/lib/api/hooks/use-pick-sheet";
import { placeholderTeam } from "@/lib/bracket-display";
import { CHAMPIONSHIP_SLOT, getRound, resolveMatchups, type CfpSlot } from "@/lib/cfp";
import type { StoredPick } from "@/lib/pick-sheet";
import { getPickState } from "@/lib/pick-state";
import { placeholderLabel, playerBracket, type BracketSlotView } from "@/lib/season-bracket";
import { bracketTreeColumns, roundHeading, roundLabel } from "@/lib/user-bracket";
import { cn } from "@/lib/utils";

export type PlayoffProps = {
  games: GameWithTeams[];
  bracketQuery: UseQueryResult<BracketResult>;
  picks: StoredPick[];
  locked: boolean;
  eliminated: string[];
  save: ReturnType<typeof useSavePicks>;
};

function focusCard(gameId: string) {
  const card = document.getElementById(`game-${gameId}`);
  if (!card) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  card.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  card.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true });
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 id="the-playoff" className="font-display text-2xl">{children}</h2>;
}

export function PlayoffPicks({ bracketQuery, picks, locked, eliminated, save }: PlayoffProps) {
  const [tapped, setTapped] = useState<CfpSlot | null>(null);

  if (bracketQuery.isLoading) {
    return (
      <section aria-labelledby="the-playoff" className="flex flex-col gap-3">
        <Heading>The playoff</Heading>
        <div className={GRID}>{[0, 1, 2, 3].map((i) => <GameCardSkeleton key={i} />)}</div>
      </section>
    );
  }
  const bracket = bracketQuery.data?.bracket ?? null;
  if (bracketQuery.isError || !bracket) {
    const text = bracketQuery.isError
      ? "Couldn't load the playoff games. Reload the page to try again."
      : bracketQuery.data?.reason === "not_set_up"
        ? "The playoff games are not set up yet. Check back soon."
        : "The playoff games show up here once the bracket is announced.";
    return (
      <section aria-labelledby="the-playoff" className="flex flex-col gap-3">
        <Heading>The playoff</Heading>
        <p className="text-base">{text}</p>
      </section>
    );
  }

  const views = new Map(bracket.slots.map((s) => [s.slot, s]));
  const winners = playerBracket(bracket, picks);
  const pickByGame = new Map(picks.map((p) => [p.gameId, p]));
  const matchups = resolveMatchups(bracket.slots, winners);
  const teamName = (id: string) => bracket.teams[id]?.name ?? "that team";
  const clearedGames = new Set(save.cleared.map((c) => c.gameId));

  const advance = save.lastAdvance;
  const advanceView = advance ? views.get(advance.slot) : undefined;

  const card = (view: BracketSlotView) => {
    const { game, slot } = view;
    const [a, b] = matchups[slot] ?? [null, null];
    const home = a ? bracket.teams[a] : null;
    const away = b ? bracket.teams[b] : null;
    const known = !!home && !!away;
    const shown: GameWithTeams = {
      ...game,
      homeTeam: home ?? placeholderTeam(placeholderLabel(bracket, slot, 0)),
      awayTeam: away ?? placeholderTeam(placeholderLabel(bracket, slot, 1))
    };
    const pick = pickByGame.get(game.id);
    const winner = pick ? bracket.teams[pick.winningTeamId] : undefined;
    const arriving = advance?.slot === slot;
    return (
      <div
        key={slot}
        className={cn("flex w-full max-w-md min-w-0 flex-col gap-1", slot === CHAMPIONSHIP_SLOT && "col-span-full")}
      >
        <div
          id={`game-${game.id}`}
          key={arriving ? `${slot}-${advance.teamId}` : slot}
          className={cn("min-w-0", arriving && "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300")}
        >
          <PickGameCard
            game={shown}
            selectedTeamId={pick?.winningTeamId}
            onTeamSelect={
              !locked && known
                ? (teamId) => {
                    setTapped(slot);
                    save.pick({ gameId: game.id, winningTeamId: teamId });
                  }
                : undefined
            }
            locked={locked && winner ? { winner, state: getPickState(game, winner.id, eliminated) } : null}
          />
        </div>
        {!locked && !known && <p className="text-base text-muted-foreground">Pick the games before this one first.</p>}
        {locked && !pick && <p className="text-xs text-muted-foreground">No pick</p>}
        {!locked && clearedGames.has(game.id) && !pick && <p className="text-base font-semibold text-miss">Pick again</p>}
        {!locked && tapped === slot && advance && advanceView && winners[slot] && (
          <p aria-live="polite" className="flex flex-wrap items-center gap-x-3 text-base">
            <span>
              {slot === CHAMPIONSHIP_SLOT
                ? `${teamName(advance.teamId)} is your champion.`
                : `${teamName(advance.teamId)} moves on to the ${roundLabel(getRound(advance.slot))}.`}
            </span>
            {slot !== CHAMPIONSHIP_SLOT && (
              <Button type="button" variant="outline" className="min-h-11" onClick={() => focusCard(advanceView.game.id)}>
                Show me
              </Button>
            )}
          </p>
        )}
        {!locked && tapped === slot && (
          <ClearedNotice cleared={save.cleared} teamName={teamName} onDismiss={save.dismissCleared} />
        )}
      </div>
    );
  };

  return (
    <section aria-labelledby="the-playoff" className="flex flex-col gap-6">
      <Heading>The playoff</Heading>
      {bracketTreeColumns(bracket.slots).map((column) => (
        <div key={column[0]} className="flex flex-col gap-3">
          <h3 className="font-display text-xl">{roundHeading(getRound(column[0]))}</h3>
          <div className={GRID}>{column.map((slot) => card(views.get(slot)!))}</div>
        </div>
      ))}
    </section>
  );
}

