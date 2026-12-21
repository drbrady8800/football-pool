"use client";

import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useUser } from "@clerk/nextjs";

import { HeaderSignInButton } from "@/components/auth/header-user-button";
import { useViewer } from "@/components/auth/viewer-context";
import { BracketRounds } from "@/components/bracket/bracket-rounds";
import { BracketTree } from "@/components/bracket/bracket-tree";
import { ChampionBand } from "@/components/bracket/champion-band";
import { MatchupCellSkeleton } from "@/components/bracket/matchup-cell";
import { LockCountdown } from "@/components/lock-countdown";
import { PicksHidden } from "@/components/picks-hidden";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/states/empty-state";
import type { PickWithGameTeamUser } from "@/db/types";
import { useSeasonBracket } from "@/lib/api/hooks/use-bracket";
import { useSeasonScoring } from "@/lib/api/hooks/use-scoring";
import { usePicks } from "@/lib/api/hooks/use-picks";
import { useUsers } from "@/lib/api/hooks/use-users";
import { useYear, useYearHref } from "@/lib/contexts/year-context";
import { CHAMPIONSHIP_SLOT } from "@/lib/cfp";
import { labelPlayer } from "@/lib/players";
import { reachContext, type ScoringGame } from "@/lib/scoring";
import { type ReachContext } from "@/lib/reach";
import { playerBracket } from "@/lib/season-bracket";
import type { SlotWinners } from "@/lib/user-bracket";

export type BracketCardData = { picks: Map<string, PickWithGameTeamUser> | null; winners: SlotWinners | null; reach: ReachContext };
const NO_GAMES: ScoringGame[] = [];
const RESULTS = "results";

export function BracketView() {
  const { year } = useYear();
  const yearHref = useYearHref();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const viewer = useViewer();
  const { isLoaded, isSignedIn } = useUser();
  const users = useUsers(year);
  const bracketQuery = useSeasonBracket(year);
  const scoring = useSeasonScoring(year);
  const reach = useMemo(() => reachContext(scoring.data?.games ?? NO_GAMES, scoring.data?.bracket ?? null), [scoring.data]);

  const players = users.data ?? [];
  const asked = params.get("player");
  const choice = asked ?? (viewer && players.some((p) => p.id === viewer.playerId) ? viewer.playerId : RESULTS);
  const playerId = choice === RESULTS ? null : choice;
  const picksQuery = usePicks({ userId: playerId ?? undefined, year, enabled: !!playerId });
  const hidden = !!playerId && !!picksQuery.data?.hidden;
  const shownPicks = playerId && !hidden ? picksQuery.data?.picks ?? null : null;
  const bracket = bracketQuery.data?.bracket ?? null;

  const data = useMemo<BracketCardData>(() => ({
    picks: shownPicks ? new Map(shownPicks.map((p) => [p.gameId, p])) : null,
    winners: shownPicks && bracket ? playerBracket(bracket, shownPicks) : null,
    reach
  }), [shownPicks, bracket, reach]);

  const choose = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("player", id);
    router.replace(yearHref(`${pathname}?${next.toString()}`));
  };

  const name = players.find((p) => p.id === playerId)?.name;
  const final = bracket?.slots.find((s) => s.slot === CHAMPIONSHIP_SLOT)?.game;
  const champion = (() => {
    if (!bracket) return null;
    if (shownPicks) {
      const pick = data.picks?.get(final!.id);
      if (!pick) return null;
      const result = final!.isComplete && final!.winningTeamId ? (final!.winningTeamId === pick.winningTeamId ? "correct" : "incorrect") : null;
      return { title: `${name}'s champion`, team: pick.winningTeam, result } as const;
    }
    if (!playerId && final?.isComplete && final.winningTeamId) {
      const team = [final.homeTeam, final.awayTeam].find((t) => t?.id === final.winningTeamId) ?? bracket.teams[final.winningTeamId];
      return team ? ({ title: "Champion", team, result: null } as const) : null;
    }
    return null;
  })();

  return (
    <div className="flex w-full flex-col gap-4">
      <h1 className="font-display text-3xl font-bold">Bracket</h1>
      {bracketQuery.isError ? (
        <p role="alert" className="text-miss">Couldn&apos;t load the bracket. Reload the page to try again.</p>
      ) : bracketQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 easy:grid-cols-1">
          {[0, 1, 2, 3].map((i) => <MatchupCellSkeleton key={i} />)}
        </div>
      ) : !bracket ? (
        <EmptyState title={bracketQuery.data?.reason === "not_set_up"
          ? "The playoff games are not set up yet. Check back soon."
          : "The playoff bracket shows up here once it is announced."} />
      ) : (
        <>
          <div className="flex max-w-sm flex-col gap-1">
            <label htmlFor="bracket-player" className="text-base font-medium">Show picks of</label>
            <Select value={choice} onValueChange={choose}>
              <SelectTrigger id="bracket-player"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={RESULTS}>Results only</SelectItem>
                {players.map((p) => <SelectItem key={p.id} value={p.id}>{labelPlayer(p.name, p.isHidden)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {hidden && bracketQuery.data && <PicksHidden window={bracketQuery.data.window} />}
          {!hidden && bracketQuery.data?.window.state === "open" && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <LockCountdown window={bracketQuery.data.window} />
              {isLoaded && !isSignedIn && <HeaderSignInButton label="Sign in to make your picks" />}
            </div>
          )}
          {playerId && picksQuery.isError && <p role="alert" className="text-miss">Couldn&apos;t load these picks. Reload the page to try again.</p>}
          {champion && <ChampionBand {...champion} seed={bracket?.seeds[champion.team.id]} />}
          <BracketRounds bracket={bracket} data={data} />
          <BracketTree bracket={bracket} data={data} />
        </>
      )}
    </div>
  );
}
