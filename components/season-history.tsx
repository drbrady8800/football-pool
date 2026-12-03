"use client";

import Link from "next/link";

import { PenCircle } from "@/components/auth/pen-circle";
import { useViewer } from "@/components/auth/viewer-context";
import { Skeleton } from "@/components/ui/skeleton";
import { useUserHistory } from "@/lib/api/hooks/use-users";
import { formatOrdinal } from "@/lib/scoring";
import { type SeasonHistory as Season } from "@/lib/types";

const unit = (n: number) => (n === 1 ? "point" : "points");

function finishText(s: Season): string {
  if (s.rank === null) return "Not started";
  return `${s.tied ? "Tied " : ""}${formatOrdinal(s.rank)} of ${s.players}`;
}

function pointsText(s: Season): string {
  if (s.maxPoints !== null) return `${s.points} ${unit(s.points)}, up to ${s.maxPoints} possible`;
  const tiebreaker = s.predictionPoints > 0 ? `, ${s.predictionPoints} from the tiebreaker` : "";
  return `${s.points} ${unit(s.points)}${tiebreaker}`;
}

function Row({ s, userId, current, circled }: { s: Season; userId: string; current: boolean; circled: boolean }) {
  const finish = finishText(s);
  const body = (
    <>
      <span className={`w-12 shrink-0 tabular-nums ${current ? "font-bold" : "text-muted-foreground"}`}>{s.season}</span>
      <span className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-3">
        <span className="font-semibold">
          {circled ? (
            <>
              <PenCircle delayMs={0} durationMs={0}>
                {formatOrdinal(1)}
              </PenCircle>
              {finish.slice(formatOrdinal(1).length)}
            </>
          ) : (
            finish
          )}
        </span>
        <span className="text-sm text-muted-foreground">{pointsText(s)}</span>
      </span>
    </>
  );
  const cls = "flex min-h-11 items-center gap-3 py-1.5";
  return (
    <li className="border-b last:border-b-0">
      {current ? (
        <div aria-current="page" className={cls}>
          {body}
        </div>
      ) : (
        <Link
          href={`/leaderboard/${userId}?year=${s.season}`}
          className={`${cls} rounded-sm hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
        >
          {body}
        </Link>
      )}
    </li>
  );
}

export function SeasonHistory({ userId, year }: { userId: string; year: number }) {
  const { data, isLoading, isError } = useUserHistory(userId);
  const own = useViewer()?.playerId === userId;

  // Newest finished season the player won outright or tied.
  const circledSeason = data?.find((s) => s.maxPoints === null && s.rank === 1)?.season;

  return (
    <section id="history" aria-labelledby="history-heading" className="scroll-mt-20 px-6 pb-6">
      <h2 id="history-heading" className="mb-1 text-base font-semibold">
        History
      </h2>
      {isLoading ? (
        <div className="space-y-2" aria-hidden="true">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : isError ? (
        <p className="py-2 text-sm">Couldn&apos;t load the history. Reload the page to try again.</p>
      ) : !data || data.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">
          No seasons yet. {own ? "Your" : "Their"} first one will show up here.
        </p>
      ) : (
        <ul className="border-t">
          {data.map((s) => (
            <Row key={s.season} s={s} userId={userId} current={s.season === year} circled={s.season === circledSeason} />
          ))}
        </ul>
      )}
    </section>
  );
}
