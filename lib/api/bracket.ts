import { apiFetch } from "@/lib/api/client";
import type { PicksWindow } from "@/lib/pick-lock";
import type { SeasonBracket } from "@/lib/season-bracket";

export type BracketResult = {
  bracket: SeasonBracket | null;
  reason: "no_bracket" | "not_set_up" | null;
  window: PicksWindow;
};

export async function getBracket(year?: number): Promise<BracketResult> {
  return apiFetch<BracketResult>("/bracket", {
    query: { year: year || undefined },
    errorMessage: "Couldn't load the bracket. Reload the page to try again.",
    fixedMessage: true
  });
}
