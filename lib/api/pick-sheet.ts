import { apiFetch } from "@/lib/api/client";
import type { PickSheet } from "@/db/utils/pick-sheet";
import type { ClearedGamePick } from "@/lib/pick-sheet";

export type { PickSheet };

export async function getPickSheet(year: number): Promise<PickSheet> {
  const data = await apiFetch<{ sheet: PickSheet }>("/picks/me", {
    query: { year },
    errorMessage: "Couldn't load your picks. Reload the page to try again.",
    fixedMessage: true
  });
  return data.sheet;
}

export function putPickSheet(
  year: number,
  body: { choices?: { gameId: string; winningTeamId: string }[]; score?: number }
): Promise<{ sheet: PickSheet; cleared: ClearedGamePick[] }> {
  return apiFetch("/picks/me", {
    method: "PUT",
    query: { year },
    json: body,
    errorMessage: "Not saved. Try again."
  });
}

export function submitPickSheet(year: number): Promise<{ sheet: PickSheet }> {
  return apiFetch("/picks/me/submit", {
    method: "POST",
    query: { year },
    errorMessage: "Couldn't submit your picks. Try again."
  });
}
