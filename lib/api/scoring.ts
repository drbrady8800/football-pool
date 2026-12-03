import { apiFetch } from "@/lib/api/client";
import { type SeasonPayload } from "@/lib/types";

export async function getSeasonScoring(year: number): Promise<SeasonPayload> {
  return apiFetch<SeasonPayload>("/scoring", {
    query: { year },
    errorMessage: "Couldn't load the season. Reload the page to try again.",
    fixedMessage: true
  });
}
