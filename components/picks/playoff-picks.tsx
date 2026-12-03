"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { ClearedNotice } from "@/components/picks/cleared-notice";
import { GRID } from "@/components/picks/bowl-picks";
import { GameCardSkeleton } from "@/components/game-card";
import { focusPickCard, PickGameCard } from "@/components/picks/pick-game-card";
import { Button } from "@/components/ui/button";
import type { GameWithTeams } from "@/db/types";
import type { BracketResult } from "@/lib/api/bracket";
import type { useSavePicks } from "@/lib/api/hooks/use-pick-sheet";
import { slotSides, type Side } from "@/lib/bracket-display";
import { CHAMPIONSHIP_SLOT, getRound, resolveMatchups, type CfpSlot } from "@/lib/cfp";
import type { ReachContext } from "@/lib/reach";
import type { StoredPick } from "@/lib/pick-sheet";
import { placeholderLabel, playerBracket, type BracketSlotView } from "@/lib/season-bracket";
import { bracketTreeColumns, roundHeading, roundLabel } from "@/lib/user-bracket";
import { cn } from "@/lib/utils";

export type PlayoffProps = {
  games: GameWithTeams[];
  bracketQuery: UseQueryResult<BracketResult>;
  picks: StoredPick[];
  locked: boolean;
  reach: ReachContext;
  save: ReturnType<typeof useSavePicks>;
};

function focusCard(gameId: string) {
  const card = document.getElementById(`game-${gameId}`);
  if (!card) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  card.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  focusPickCard(card);
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 id="the-playoff" className="font-display text-2xl">{children}</h2>;
}

export function PlayoffPicks({ bracketQuery, picks, locked, reach, save }: PlayoffProps) {
  const [tapped, setTapped] = useState<CfpSlot | null>(null);
  // cleared cards say "Pick again" until they are picked, whatever else happens meanwhile
  const [again, setAgain] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (save.cleared.length > 0) setAgain((prev) => new Set([...prev, ...save.cleared.map((c) => c.gameId)]));
  }, [save.cleared]);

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
  const advance = save.lastAdvance;
  const advanceView = advance ? views.get(advance.slot) : undefined;
  const teamOf = (side: Side) => ("team" in side ? side.team : null);
  const announce =
    !locked && tapped !== null && advance && winners[tapped]
      ? tapped === CHAMPIONSHIP_SLOT
        ? `${teamName(advance.teamId)} is your champion.`
        : `${teamName(advance.teamId)} moves on to the ${roundLabel(getRound(advance.slot))}.`
      : "";

  const card = (view: BracketSlotView) => {
    const { game, slot } = view;
    const [a, b] = matchups[slot] ?? [null, null];
    const home = a ? bracket.teams[a] ?? null : null;
    const away = b ? bracket.teams[b] ?? null : null;
    const known = !!home && !!away;
    // a side with no team yet stays null; the card words it ("Winner of ...", "To be decided")
    const predicted: GameWithTeams = { ...game, homeTeam: home, awayTeam: away, homeTeamId: null, awayTeamId: null };
    const labels = {
      home: home ? undefined : placeholderLabel(bracket, slot, 0),
      away: away ? undefined : placeholderLabel(bracket, slot, 1)
    };
    // after the lock the card shows the real game (as /bracket does) with the pick marked on it
    const sides = slotSides(bracket, view, winners);
    const shown: GameWithTeams = !locked
      ? predicted
      : game.homeTeam && game.awayTeam
        ? game
        : { ...game, homeTeam: teamOf(sides[0]), awayTeam: teamOf(sides[1]), homeTeamId: null, awayTeamId: null };
    const shownLabels = locked
      ? { home: shown.homeTeam ? undefined : placeholderLabel(bracket, slot, 0), away: shown.awayTeam ? undefined : placeholderLabel(bracket, slot, 1) }
      : labels;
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
          className="relative min-w-0"
        >
          {arriving && !locked && (
            // a brief ring that fades out; only this span remounts, never the team buttons
            <span
              key={advance.teamId}
              aria-hidden
              style={{ animationFillMode: "forwards" }}
              className="pointer-events-none absolute inset-0 rounded-card ring-2 ring-ink motion-safe:animate-out motion-safe:fade-out motion-safe:duration-700 motion-reduce:hidden"
            />
          )}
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
            undecidedLabels={shownLabels}
            locked={locked && winner ? { winner, loser: pick ? bracket.teams[pick.losingTeamId] : undefined, reach } : null}
          />
        </div>
        {!locked && !known && <p className="text-base text-muted-foreground">Pick the games before this one first.</p>}
        {locked && !pick && <p className="text-base text-muted-foreground">No pick</p>}
        {!locked && again.has(game.id) && !pick && <p className="text-base font-semibold text-miss">Pick again</p>}
        {!locked && tapped === slot && advance && advanceView && winners[slot] && (
          <p className="flex flex-wrap items-center gap-x-3 text-base">
            <span aria-hidden>{announce}</span>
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
      <p role="status" className="sr-only">{announce}</p>
      {bracketTreeColumns(bracket.slots).map((column) => (
        <div key={column[0]} className="flex flex-col gap-3">
          <h3 className="font-display text-xl">{roundHeading(getRound(column[0]))}</h3>
          <div className={GRID}>{column.map((slot) => card(views.get(slot)!))}</div>
        </div>
      ))}
    </section>
  );
}

