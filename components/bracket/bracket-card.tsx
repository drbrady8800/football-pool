"use client";

import { getPickStatus, outLabel, pickNotShown } from "@/components/game-card/card-logic";
import { MatchupCell, type CellRow } from "@/components/bracket/matchup-cell";
import { useYearHref } from "@/lib/contexts/year-context";
import { getPickState } from "@/lib/pick-state";
import type { ReachContext } from "@/lib/reach";
import { type Side, slotSides } from "@/lib/bracket-display";
import type { SeasonBracket, BracketSlotView } from "@/lib/season-bracket";
import type { SlotWinners } from "@/lib/user-bracket";
import type { PickWithGameTeamUser } from "@/db/types";

type Props = {
  bracket: SeasonBracket;
  view: BracketSlotView;
  picks: Map<string, PickWithGameTeamUser> | null; // gameId -> the shown player's pick; null = results only
  winners: SlotWinners | null;
  reach: ReachContext;
};

// One game of the bracket, drawn as a bracket matchup cell. A side with no team yet stays empty (the card
// shows "To be decided" / "Winner of ...") and the shown player's pick sits on top.
export function BracketCard({ bracket, view, picks, winners, reach }: Props) {
  const yearHref = useYearHref();
  const { game } = view;
  const sides = slotSides(bracket, view, winners);
  const teamOf = (s: Side) => ("team" in s ? s.team : null);
  const labelOf = (s: Side) => ("placeholder" in s ? s.placeholder : undefined);
  // Keep the game's own home/away (and its scores) when both teams are known.
  const both = !!(game.homeTeam && game.awayTeam);
  const teams = both ? [game.homeTeam, game.awayTeam] : [teamOf(sides[0]), teamOf(sides[1])];
  const scores = [game.homeTeamScore, game.awayTeamScore];
  const pick = picks?.get(game.id);
  const predicted = sides.some((s) => "team" in s && s.predicted);
  const shownIds = sides.map((s) => ("team" in s ? s.team.id : null));
  const dead = !!pick && getPickState(game, pick.winningTeamId, reach) === "dead";
  const notShown = !!pick && pickNotShown(shownIds, pick.winningTeamId);
  const rows = [0, 1].map((i): CellRow => ({
    team: teams[i] ?? null,
    label: labelOf(sides[i]),
    score: both ? scores[i] : null,
    pick: !!pick && !!teams[i] && teams[i]!.id === pick.winningTeamId,
    seed: teams[i] ? bracket.seeds[teams[i]!.id] : undefined
  })) as [CellRow, CellRow];
  return (
    <div className="flex h-full flex-col gap-1">
      <MatchupCell
        game={game}
        href={yearHref(`/games/${game.id}`)}
        rows={rows}
        status={pick ? dead ? "incorrect" : getPickStatus(game, pick.winningTeamId, []) : "none"}
        dead={dead}
        outLabel={dead ? outLabel(game.pointValue) : undefined}
      />
      {picks && !pick && <p className="text-xs text-muted-foreground">No pick</p>}
      {notShown && pick && <p className="text-xs text-muted-foreground">Their pick, {pick.winningTeam.name}, is not in this game</p>}
      {predicted && <p className="text-xs text-muted-foreground">Team shown is their pick to get here</p>}
    </div>
  );
}
