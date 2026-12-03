import { parseYear } from "@/lib/year";
import { getBowlYear } from "@/lib/utils";

// Reads ?year=. Blank means the current season; anything else must be a known season.
// `extra` lists further valid seasons (a local test season).
export function parseSeasonParam(
  raw: string | null | undefined,
  currentYear: number = getBowlYear(),
  extra: readonly number[] = []
): { ok: true; season: number } | { ok: false; response: Response } {
  if (raw === null || raw === undefined || raw === "") return { ok: true, season: currentYear };
  const season = parseYear(raw, currentYear) ?? (extra.find((y) => String(y) === raw) ?? null);
  if (season !== null) return { ok: true, season };
  return {
    ok: false,
    response: Response.json({ error: "Unknown season. Pick a season from the list." }, { status: 400 })
  };
}
