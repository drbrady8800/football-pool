"use client";
import { useMemo } from "react";

import { MoreDetails } from "@/components/states/more-details";
import { type Team } from "@/db/types";
import { useSeasonScoring } from "@/lib/api/hooks/use-scoring";
import { cardSplit, summarizePicks, type GameSummary } from "@/lib/pick-summary";

type Split = ReturnType<typeof cardSplit>;
type SplitTeam = Pick<Team, "name" | "abbreviation" | "primaryColor">;

export function usePickSummaries(year: number): Record<string, GameSummary> | null {
  const { data } = useSeasonScoring(year);
  return useMemo(() => (data ? summarizePicks(data) : null), [data]);
}

const pct = (n: number, of: number) => Math.round((n / of) * 100);

// One bar, a segment per team in its own color, a gap between, "other" muted. Nothing before lock (no picks).
export function PickSplit({ split, home, away }: { split: Split; home: SplitTeam; away: SplitTeam }) {
  if (split.pickers === 0) return null;
  const label = (t: SplitTeam) => t.abbreviation.trim() || t.name;
  const aria = `${split.home} of ${split.pickers} picked ${home.name}, ${split.away} picked ${away.name}${split.other > 0 ? `, ${split.other} picked another team` : ""}`;
  const segments = [
    { key: "home", n: split.home, style: { backgroundColor: home.primaryColor } },
    { key: "away", n: split.away, style: { backgroundColor: away.primaryColor } },
    { key: "other", n: split.other, style: { backgroundColor: "var(--chart-muted)" } }
  ].filter((s) => s.n > 0);
  return (
    <MoreDetails label="More: who picked what">
    <div role="img" aria-label={aria} className="flex w-full min-w-0 flex-col gap-1 bg-transparent">
      <div className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-pill">
        {segments.map((s) => (
          <span key={s.key} style={{ ...s.style, flexGrow: s.n }} className="h-full" />
        ))}
      </div>
      <p aria-hidden className="flex justify-between gap-2 text-xs text-ink">
        <span className="min-w-0">{label(home)} {pct(split.home, split.pickers)}% ({split.home})</span>
        {split.other > 0 && <span>Other {split.other}</span>}
        <span className="min-w-0 text-right">{label(away)} {pct(split.away, split.pickers)}% ({split.away})</span>
      </p>
    </div>
    </MoreDetails>
  );
}
