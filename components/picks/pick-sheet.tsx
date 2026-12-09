"use client";

import { useUser } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useViewer } from "@/components/auth/viewer-context";
import { GameCardSkeleton } from "@/components/game-card";
import { BowlPicks, GRID } from "@/components/picks/bowl-picks";
import { focusPickCard } from "@/components/picks/pick-game-card";
import { PickStatusBar, SubmitControl } from "@/components/picks/pick-status-bar";
import { SubmitDialog } from "@/components/picks/submit-dialog";
import { PlayoffPicks } from "@/components/picks/playoff-picks";
import { TiebreakerField, type TiebreakerState } from "@/components/picks/tiebreaker-field";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { SignInPrompt } from "@/components/states/sign-in-prompt";
import { Skeleton } from "@/components/ui/skeleton";
import { isMockSeason, mockSeasonLabel } from "@/config/seasons/mock";
import { useSeasonBracket } from "@/lib/api/hooks/use-bracket";
import { useGames } from "@/lib/api/hooks/use-games";
import { useSeasonScoring } from "@/lib/api/hooks/use-scoring";
import { reachContext, type ScoringGame } from "@/lib/scoring";
import { usePickSheet, useSavePicks, useSubmitPicks } from "@/lib/api/hooks/use-pick-sheet";
import { PageHeading } from "@/components/page";
import { useYear } from "@/lib/contexts/year-context";
import { ApiError } from "@/lib/api/client";
import { sheetCompleteness, sheetProgressLabel, submitBlocker, type SheetMissing } from "@/lib/pick-sheet";

const JUST_SUBMITTED = "picks-just-submitted";

const NO_GAMES: ScoringGame[] = [];
const label = (year: number) => (isMockSeason(year) ? mockSeasonLabel(year) : String(year));

export function PickSheetView() {
  const { year } = useYear();
  const viewer = useViewer();
  const { isLoaded, isSignedIn } = useUser();
  const path = usePathname();

  const sheetQuery = usePickSheet(year, !!viewer);
  const gamesQuery = useGames(year);
  const bracketQuery = useSeasonBracket(year);
  const scoring = useSeasonScoring(year);
  const reach = useMemo(
    () => reachContext(scoring.data?.games ?? NO_GAMES, scoring.data?.bracket ?? null),
    [scoring.data]
  );
  const save = useSavePicks(year);
  const submit = useSubmitPicks(year);
  const [confirming, setConfirming] = useState(false);
  const [tiebreaker, setTiebreaker] = useState<TiebreakerState>({ problem: false, blank: false, failed: false, saving: false });
  const doneRef = useRef<HTMLParagraphElement>(null);

  const sheet = sheetQuery.data;
  const games = useMemo(() => gamesQuery.data ?? [], [gamesQuery.data]);
  const bowls = useMemo(
    () => games.filter((g) => g.cfpSlot === null).sort((a, b) => new Date(a.gameDate).getTime() - new Date(b.gameDate).getTime()),
    [games]
  );
  const locked = sheet?.window.state === "locked";
  const submitted = !!sheet?.submitted;
  // read-only once the lock has passed or the sheet is submitted: either way the picks are final
  const final = !!locked || submitted;
  const bracket = bracketQuery.data?.bracket ?? null;
  const bracketReady = !bracketQuery.isLoading && (bracketQuery.isError || bracketQuery.data !== undefined);
  const check = useMemo(
    () => (sheet && bracketReady
      ? sheetCompleteness({
          bracket: bracket ? bracket.slots : null,
          games: games.map((g) => ({ id: g.id, cfpSlot: g.cfpSlot, homeTeamId: g.homeTeamId, awayTeamId: g.awayTeamId })),
          picks: sheet.picks,
          score: sheet.score
        })
      : null),
    [sheet, bracket, bracketReady, games]
  );
  const progressText = check ? sheetProgressLabel(check) : "";
  const blocker = submitBlocker(check, { saving: save.status === "saving", tiebreaker });
  const onTiebreaker = useCallback((state: TiebreakerState) => setTiebreaker(state), []);
  const confirm = () =>
    submit.mutate(undefined, {
      onSuccess: () => {
        setConfirming(false);
        // A full load, not a client update: while the pick gate was on, Next's router cached
        // prefetched links as redirects to /picks, and only a fresh page drops them.
        sessionStorage.setItem(JUST_SUBMITTED, "1");
        window.location.reload();
      }
    });
  // After that reload, announce the submission as before.
  useEffect(() => {
    if (!submitted || sessionStorage.getItem(JUST_SUBMITTED) !== "1") return;
    sessionStorage.removeItem(JUST_SUBMITTED);
    doneRef.current?.focus();
  }, [submitted]);

  // Stable for the life of the page, so a pick does not re-render every bowl card.
  const latestPick = useRef(save.pick);
  useLayoutEffect(() => {
    latestPick.current = save.pick;
  });
  const onPick = useCallback((gameId: string, winningTeamId: string) => latestPick.current({ gameId, winningTeamId }), []);

  const goNext = () => {
    const ids = [...bowls, ...games.filter((g) => g.cfpSlot !== null)].map((g) => g.id);
    const taken = new Set(sheet?.picks.map((p) => p.gameId));
    const card = ids.filter((id) => !taken.has(id)).map((id) => document.getElementById(`game-${id}`)).find((el) => el !== null) ?? null;
    if (!card) return;
    card.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    focusPickCard(card);
  };

  const title = <PageHeading title="My picks" />;

  if (!isLoaded) return <div className="flex flex-col gap-4">{title}<Skeleton className="h-24 w-full" /></div>;
  if (!isSignedIn) return <div className="flex flex-col gap-4">{title}<SignInPrompt action="make your picks" /></div>;
  if (!viewer) {
    return (
      <div className="flex flex-col gap-4">
        {title}
        <EmptyState title="Choose your player to make picks." href={`/welcome?from=${encodeURIComponent(path)}`} linkLabel="Choose your player" />
      </div>
    );
  }
  if (sheetQuery.isError || gamesQuery.isError) {
    return <div className="flex flex-col gap-4">{title}<ErrorState message="Couldn't load your picks. Reload the page to try again." /></div>;
  }
  if (!sheet || gamesQuery.isLoading) {
    return (
      <div className="flex flex-col gap-4">
        {title}
        <div className={GRID}>{[0, 1, 2, 3, 4, 5].map((i) => <GameCardSkeleton key={i} />)}</div>
      </div>
    );
  }
  if (sheet.window.state === "none") {
    return <div className="flex flex-col gap-4">{title}<EmptyState title={`Picks for ${label(year)} open once the bowl games are set.`} /></div>;
  }

  return (
    <div className="flex flex-col gap-6">
      {title}
      <PickStatusBar
        label={progressText || "Loading your picks"}
        picked={check?.picked ?? 0}
        total={check?.total ?? 0}
        window={sheet.window}
        status={save.status}
        error={save.error}
        errorId={save.errorId}
        locked={!!locked}
        submittedAt={sheet.submittedAt}
        blocker={blocker}
        onNext={goNext}
        onSubmit={() => { submit.reset(); setConfirming(true); }}
      />
      <p ref={doneRef} tabIndex={-1} role="status" className="sr-only">{submitted ? "Your picks are submitted and final." : ""}</p>
      <BowlPicks games={bowls} picks={sheet.picks} locked={final} reach={reach} onPick={onPick} />
      <PlayoffPicks
        games={games}
        bracketQuery={bracketQuery}
        picks={sheet.picks}
        locked={final}
        reach={reach}
        save={save}
      />
      <TiebreakerField
        score={sheet.score}
        locked={final}
        onSave={save.saveScore}
        failure={save.scoreFailure}
        onState={onTiebreaker}
      />
      {!final && (
        <section aria-labelledby="submit-heading" className="flex flex-col gap-2 border-t pt-4">
          <h2 id="submit-heading" className="font-display text-2xl">Ready to submit?</h2>
          <p className="text-base">Your picks are final once you submit. Check them first.</p>
          <SubmitControl blocker={blocker} onSubmit={() => { submit.reset(); setConfirming(true); }} />
        </section>
      )}
      <SubmitDialog
        open={confirming}
        onOpenChange={setConfirming}
        onConfirm={confirm}
        submitting={submit.isPending}
        error={submit.error ? submit.error.message : null}
        missing={submit.error instanceof ApiError && submit.error.code === "incomplete" ? ((submit.error.data as { missing?: SheetMissing } | undefined)?.missing ?? null) : null}
        bowls={bowls}
        bracket={bracket}
        picks={sheet.picks}
        score={sheet.score}
      />
    </div>
  );
}
