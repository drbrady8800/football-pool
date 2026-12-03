"use client";

import { useUser } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { useCallback, useMemo } from "react";

import { useViewer } from "@/components/auth/viewer-context";
import { GameCardSkeleton } from "@/components/game-card";
import { BowlPicks, GRID } from "@/components/picks/bowl-picks";
import { focusPickCard } from "@/components/picks/pick-game-card";
import { PickStatusBar } from "@/components/picks/pick-status-bar";
import { PlayoffPicks } from "@/components/picks/playoff-picks";
import { TiebreakerField } from "@/components/picks/tiebreaker-field";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { SignInPrompt } from "@/components/states/sign-in-prompt";
import { Skeleton } from "@/components/ui/skeleton";
import { MOCK_SEASON, MOCK_SEASON_LABEL } from "@/config/seasons/mock";
import { useSeasonBracket } from "@/lib/api/hooks/use-bracket";
import { useGames } from "@/lib/api/hooks/use-games";
import { useSeasonScoring } from "@/lib/api/hooks/use-scoring";
import { reachContext, type ScoringGame } from "@/lib/scoring";
import { usePickSheet, useSavePicks } from "@/lib/api/hooks/use-pick-sheet";
import { useYear } from "@/lib/contexts/year-context";
import { pickProgress } from "@/lib/pick-sheet";

const NO_GAMES: ScoringGame[] = [];
const label = (year: number) => (year === MOCK_SEASON ? MOCK_SEASON_LABEL : String(year));

export function PickSheetView() {
  const { year } = useYear();
  const viewer = useViewer();
  const { isLoaded, isSignedIn } = useUser();
  const path = usePathname();

  const sheetQuery = usePickSheet(year, !!viewer);
  const gamesQuery = useGames(year);
  const bracketQuery = useSeasonBracket(year);
  const scoring = useSeasonScoring(year);
  const eliminated = useMemo(
    () => reachContext(scoring.data?.games ?? NO_GAMES, scoring.data?.bracket ?? null).eliminatedTeamIds,
    [scoring.data]
  );
  const save = useSavePicks(year);

  const sheet = sheetQuery.data;
  const games = useMemo(() => gamesQuery.data ?? [], [gamesQuery.data]);
  const bowls = useMemo(
    () => games.filter((g) => g.cfpSlot === null).sort((a, b) => new Date(a.gameDate).getTime() - new Date(b.gameDate).getTime()),
    [games]
  );
  const locked = sheet?.window.state === "locked";
  const progress = pickProgress(games, sheet?.picks ?? []);

  const onPick = useCallback((gameId: string, winningTeamId: string) => save.pick({ gameId, winningTeamId }), [save]);

  const goNext = () => {
    const ids = [...bowls, ...games.filter((g) => g.cfpSlot !== null)].map((g) => g.id);
    const taken = new Set(sheet?.picks.map((p) => p.gameId));
    const card = ids.filter((id) => !taken.has(id)).map((id) => document.getElementById(`game-${id}`)).find((el) => el !== null) ?? null;
    if (!card) return;
    card.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    focusPickCard(card);
  };

  const title = <h1 className="font-display text-3xl font-bold">My picks</h1>;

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
        label={progress.label}
        picked={progress.picked}
        total={progress.total}
        window={sheet.window}
        status={save.status}
        error={save.error}
        errorId={save.errorId}
        locked={!!locked}
        onNext={goNext}
      />
      <BowlPicks games={bowls} picks={sheet.picks} locked={!!locked} eliminated={eliminated} onPick={onPick} />
      <PlayoffPicks
        games={games}
        bracketQuery={bracketQuery}
        picks={sheet.picks}
        locked={!!locked}
        eliminated={eliminated}
        save={save}
      />
      <TiebreakerField score={sheet.score} locked={!!locked} onSave={save.saveScore} saved={save.status === "saved" && save.lastKind === "score"}
        error={save.status === "error" && save.lastKind === "score" ? save.error : null} />
    </div>
  );
}
