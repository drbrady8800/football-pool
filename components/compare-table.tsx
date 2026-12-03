"use client";
import { Check, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { getRound } from "@/lib/cfp";
import { type CompareRow } from "@/lib/compare";
import { type ScoringGame } from "@/lib/scoring";
import { type TeamSummary } from "@/lib/types";
import { TeamLogo } from "@/components/game-card/team-logo";

const ROUND_NAMES = { first: "CFP First Round", quarterfinal: "CFP Quarterfinal", semifinal: "CFP Semifinal", championship: "CFP Championship" } as const;

type Props = {
  rows: CompareRow[];
  players: { id: string; name: string }[];
  games: ScoringGame[];
  teams: TeamSummary[];
};

export function CompareTable({ rows, players, games, teams }: Props) {
  const gameById = new Map(games.map((g) => [g.id, g]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const groups = [
    { label: "Still to play", rows: rows.filter((r) => r.status === "pending") },
    { label: "Finished", rows: rows.filter((r) => r.status === "final") }
  ].filter((g) => g.rows.length > 0);
  const stick = "sticky left-0 z-10 bg-card";

  return (
    <div className="max-w-full overflow-x-auto rounded-card border">
      <table className="w-full min-w-max border-collapse text-sm">
        <thead>
          <tr className="border-b">
            <th scope="col" className={cn(stick, "p-2 text-left font-semibold")}>Game</th>
            {players.map((p) => (
              <th key={p.id} scope="col" className="max-w-32 truncate p-2 text-left font-semibold">{p.name}</th>
            ))}
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody key={group.label}>
            <tr>
              <th scope="colgroup" colSpan={players.length + 1} className="bg-muted p-2 text-left font-display text-lg font-bold">{group.label}</th>
            </tr>
            {group.rows.map((row) => {
              const g = gameById.get(row.gameId);
              const name = g?.cfpSlot != null ? ROUND_NAMES[getRound(g.cfpSlot)] : (g?.name ?? "Game");
              return (
                <tr key={row.gameId} className={cn("border-t", row.differs && "bg-muted")}>
                  <th scope="row" className={cn(stick, "p-2 text-left font-normal", row.differs && "bg-muted")}>
                    <span className="block max-w-40 truncate font-semibold">{name}</span>
                    <span className="block text-muted-foreground">{row.pointValue} {row.pointValue === 1 ? "pt" : "pts"}</span>
                    {row.differs && <span className="block font-semibold">Different</span>}
                  </th>
                  {players.map((p) => {
                    const id = row.picks[p.id];
                    const team = id ? teamById.get(id) : undefined;
                    if (!id) return <td key={p.id} className="p-2 text-muted-foreground">No pick</td>;
                    const won = row.status === "final" && row.winningTeamId !== null ? row.winningTeamId === id : null;
                    return (
                      <td key={p.id} className="p-2">
                        <span className="flex items-center gap-2 font-display text-lg font-bold">
                          <TeamLogo url={team?.logoUrl ?? null} abbreviation={team?.abbreviation ?? "?"} className="size-6" />
                          {team?.abbreviation.trim() || team?.name || "Unknown"}
                          {won === true && <><Check aria-hidden className="size-4 text-turf" /><span className="sr-only">won</span></>}
                          {won === false && <><X aria-hidden className="size-4 text-miss" /><span className="sr-only">lost</span></>}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}
