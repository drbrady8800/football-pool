"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";

import type { GameWithTeams } from "@/db/types";
import { ApiError } from "@/lib/api/client";
import type { BracketResult } from "@/lib/api/bracket";
import { getPickSheet, putPickSheet, type PickSheet } from "@/lib/api/pick-sheet";
import { queryKeys } from "@/lib/api/query-keys";
import type { CfpSlot } from "@/lib/cfp";
import { planPickSave, pickSaveMessage, type ClearedGamePick, type PickChoice, type PickSaveCode } from "@/lib/pick-sheet";
import { nextSlot } from "@/lib/user-bracket";

export function usePickSheet(season: number, enabled = true) {
  return useQuery<PickSheet>({
    queryKey: queryKeys.picks.me(season),
    queryFn: () => getPickSheet(season),
    enabled: enabled && !!season
  });
}

type Vars = { choice: PickChoice } | { score: number };
type Status = "idle" | "saving" | "saved" | "error";
type Advance = { slot: CfpSlot; teamId: string } | null;

// Saves run one after another; each tap shows at once (the same planner the server runs) and is
// replaced by the server's answer. A failed save puts the sheet back and says why.
export function useSavePicks(season: number) {
  const client = useQueryClient();
  const key = queryKeys.picks.me(season);
  const mutationKey = ["pick-sheet", season];
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [cleared, setCleared] = useState<ClearedGamePick[]>([]);
  const [lastAdvance, setLastAdvance] = useState<Advance>(null);

  const mutation = useMutation({
    mutationKey,
    scope: { id: `pick-sheet-${season}` },
    mutationFn: (vars: Vars) =>
      putPickSheet(season, "choice" in vars ? { choices: [vars.choice] } : { score: vars.score }),
    onMutate: async (vars) => {
      await client.cancelQueries({ queryKey: key });
      const snapshot = client.getQueryData<PickSheet>(key);
      setStatus("saving");
      setError(null);
      if (snapshot && "choice" in vars) {
        const games = client.getQueryData<GameWithTeams[]>(queryKeys.games.list(season)) ?? [];
        const bracket = client.getQueryData<BracketResult>(queryKeys.bracket(season))?.bracket ?? null;
        const result = planPickSave({
          bracket: bracket ? bracket.slots : null,
          games: games.map((g) => ({ id: g.id, cfpSlot: g.cfpSlot, homeTeamId: g.homeTeamId, awayTeamId: g.awayTeamId })),
          stored: snapshot.picks,
          choices: [vars.choice]
        });
        if (result.ok) {
          client.setQueryData<PickSheet>(key, { ...snapshot, picks: result.plan.picks });
          setCleared(result.plan.cleared);
          const slot = games.find((g) => g.id === vars.choice.gameId)?.cfpSlot;
          if (slot && bracket) setLastAdvance({ slot: (nextSlot(bracket.slots, slot as CfpSlot) ?? slot) as CfpSlot, teamId: vars.choice.winningTeamId });
          else setLastAdvance(null);
        }
      } else if (snapshot && "score" in vars) {
        client.setQueryData<PickSheet>(key, { ...snapshot, score: vars.score });
      }
      return { snapshot };
    },
    onSuccess: (data) => {
      client.setQueryData(key, data.sheet);
      setCleared(data.cleared);
      client.invalidateQueries({ queryKey: ["standings", season] });
      client.invalidateQueries({ queryKey: ["users"] });
      if (client.isMutating({ mutationKey }) <= 1) setStatus("saved");
    },
    onError: (e, _vars, context) => {
      if (context?.snapshot) client.setQueryData(key, context.snapshot);
      setError(e instanceof ApiError ? e.message : pickSaveMessage("network"));
      setStatus("error");
      setLastAdvance(null);
      if (e instanceof ApiError && (e.code === "locked" || e.code === "not_open")) {
        client.invalidateQueries({ queryKey: key });
        client.invalidateQueries({ queryKey: queryKeys.bracket(season) });
      }
    }
  });

  const pick = useCallback((choice: PickChoice) => mutation.mutate({ choice }), [mutation]);
  const saveScore = useCallback((score: number) => mutation.mutate({ score }), [mutation]);
  const dismissCleared = useCallback(() => setCleared([]), []);
  return { pick, saveScore, status, error, cleared, lastAdvance, dismissCleared };
}

export type { PickSaveCode };
