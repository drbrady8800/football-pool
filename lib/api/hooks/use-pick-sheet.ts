"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";

import type { GameWithTeams } from "@/db/types";
import { ApiError } from "@/lib/api/client";
import type { BracketResult } from "@/lib/api/bracket";
import { getPickSheet, putPickSheet, submitPickSheet, type PickSheet } from "@/lib/api/pick-sheet";
import { invalidateSeason, queryKeys } from "@/lib/api/query-keys";
import type { CfpSlot } from "@/lib/cfp";
import { pickSaveMessage, replayPending, type ClearedGamePick, type PendingSave, type PickChoice } from "@/lib/pick-sheet";
import { nextSlot } from "@/lib/user-bracket";

export function usePickSheet(season: number, enabled = true) {
  return useQuery<PickSheet>({
    queryKey: queryKeys.picks.me(season),
    queryFn: () => getPickSheet(season),
    enabled: enabled && !!season
  });
}

type Status = "idle" | "saving" | "saved" | "error";
type Advance = { slot: CfpSlot; teamId: string } | null;
type Entry = { id: number; save: PendingSave };

// Saves run one after another. The page always shows the last server-confirmed sheet with the
// saves still waiting replayed on top, so a failed save drops out and an older answer never undoes
// a newer tap.
export function useSavePicks(season: number) {
  const client = useQueryClient();
  const key = queryKeys.picks.me(season);
  const mutationKey = ["pick-sheet", season];
  const [status, setStatus] = useState<Status>("idle");
  const [lastKind, setLastKind] = useState<"pick" | "score">("pick");
  const [error, setError] = useState<string | null>(null);
  const [errorId, setErrorId] = useState(0);
  const [cleared, setCleared] = useState<ClearedGamePick[]>([]);
  const [scoreFailure, setScoreFailure] = useState<{ score: number; error: string } | null>(null);
  const [lastAdvance, setLastAdvance] = useState<Advance>(null);
  const confirmed = useRef<PickSheet | null>(null);
  const pending = useRef<Entry[]>([]);
  const counter = useRef(0);

  const context = () => ({
    games: client.getQueryData<GameWithTeams[]>(queryKeys.games.list(season)) ?? [],
    bracket: client.getQueryData<BracketResult>(queryKeys.bracket(season))?.bracket ?? null
  });

  // Returns the replay's cleared list so callers can show it.
  const render = () => {
    const base = confirmed.current;
    if (!base) return [] as ClearedGamePick[];
    const { games, bracket } = context();
    const r = replayPending({
      bracket: bracket ? bracket.slots : null,
      games: games.map((g) => ({ id: g.id, cfpSlot: g.cfpSlot, homeTeamId: g.homeTeamId, awayTeamId: g.awayTeamId })),
      picks: base.picks,
      score: base.score,
      pending: pending.current.map((e) => e.save)
    });
    client.setQueryData<PickSheet>(key, { ...base, picks: r.picks, score: r.score });
    return r.cleared;
  };
  const drop = (id: number) => {
    pending.current = pending.current.filter((e) => e.id !== id);
  };

  const mutation = useMutation({
    mutationKey,
    scope: { id: `pick-sheet-${season}` },
    mutationFn: ({ entry }: { entry: Entry }) =>
      putPickSheet(season, "choice" in entry.save ? { choices: [entry.save.choice] } : { score: entry.save.score }),
    onSuccess: (data, { entry }) => {
      drop(entry.id);
      confirmed.current = data.sheet;
      const local = render();
      setCleared(pending.current.length === 0 ? data.cleared : local);
      setError(null);
      client.invalidateQueries({ queryKey: ["standings", season] });
      client.invalidateQueries({ queryKey: ["users"] });
      if (pending.current.length === 0) setStatus("saved");
    },
    onError: (e, { entry }) => {
      drop(entry.id);
      // the tiebreaker's own failure, kept apart from the shared status that a later pick save overwrites
      if ("score" in entry.save) setScoreFailure({ score: entry.save.score, error: e instanceof ApiError ? e.message : pickSaveMessage("network") });
      setCleared(render());
      setError(e instanceof ApiError ? e.message : pickSaveMessage("network"));
      setStatus("error");
      setErrorId((n) => n + 1);
      setLastAdvance(null);
      if (e instanceof ApiError && (e.code === "locked" || e.code === "not_open")) {
        client.invalidateQueries({ queryKey: queryKeys.bracket(season) });
      }
    },
    onSettled: () => {
      if (pending.current.length === 0) {
        confirmed.current = null;
        client.invalidateQueries({ queryKey: key });
      }
    }
  });

  const send = useCallback(
    (save: PendingSave) => {
      void client.cancelQueries({ queryKey: key });
      if (pending.current.length === 0) confirmed.current = client.getQueryData<PickSheet>(key) ?? null;
      const entry: Entry = { id: ++counter.current, save };
      pending.current = [...pending.current, entry];
      setStatus("saving");
      setError(null);
      if ("score" in save) setScoreFailure(null);
      setLastKind("choice" in save ? "pick" : "score");
      setCleared(render());
      if ("choice" in save) {
        const { games, bracket } = context();
        const slot = games.find((g) => g.id === save.choice.gameId)?.cfpSlot;
        if (slot && bracket) setLastAdvance({ slot: (nextSlot(bracket.slots, slot as CfpSlot) ?? slot) as CfpSlot, teamId: save.choice.winningTeamId });
        else setLastAdvance(null);
      }
      mutation.mutate({ entry });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mutation, client, season]
  );

  const pick = useCallback((choice: PickChoice) => send({ choice }), [send]);
  const saveScore = useCallback((score: number) => send({ score }), [send]);
  const dismissCleared = useCallback(() => setCleared([]), []);
  return { pick, saveScore, scoreFailure, status, lastKind, error, errorId, cleared, lastAdvance, dismissCleared };
}

// Makes the saved draft final. A refusal that means the sheet changed under us (already
// submitted, locked) reloads the sheet so the page shows what is true.
export function useSubmitPicks(season: number) {
  const client = useQueryClient();
  return useMutation<{ sheet: PickSheet }, Error>({
    mutationKey: ["pick-submit", season],
    mutationFn: () => submitPickSheet(season),
    onSuccess: (data) => {
      client.setQueryData(queryKeys.picks.me(season), data.sheet);
      void invalidateSeason(client, season);
    },
    onError: (e) => {
      if (e instanceof ApiError && (e.code === "already_submitted" || e.code === "locked" || e.code === "not_open" || e.code === "incomplete")) {
        client.invalidateQueries({ queryKey: queryKeys.picks.me(season) });
      }
      // Submitted elsewhere: a full load, as after a successful submit, so Next's router cache
      // drops links it cached as redirects to /picks.
      if (e instanceof ApiError && e.code === "already_submitted") window.location.reload();
    }
  });
}
