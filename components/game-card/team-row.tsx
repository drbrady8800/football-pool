import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
import { readableInk } from "@/lib/team-color";
import { type Team } from "@/db/types";
import { TeamLogo } from "./team-logo";

export type RowFill = "team" | "drained" | null;
type RowTeam = Pick<Team, "name" | "abbreviation" | "primaryColor" | "logoUrl">;

type TeamRowProps = {
  team: RowTeam;
  score: number | null;
  fill: RowFill;
  isPick?: boolean;
  lost?: boolean; // finished and not the winner
  onSelect?: () => void; // makes the row a button
  selected?: boolean;
  disabled?: boolean;
};

export function TeamRow({ team, score, fill, isPick, lost, onSelect, selected, disabled }: TeamRowProps) {
  const abbreviation = team.abbreviation.trim() || team.name;
  const style =
    fill === "team"
      ? { backgroundColor: team.primaryColor, color: readableInk(team.primaryColor) }
      : fill === null
        ? { borderLeftColor: team.primaryColor }
        : undefined;
  const className = cn(
    "flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left",
    fill === null && "border border-l-4 bg-card",
    fill === "drained" && "bg-drained text-drained-foreground",
    lost ? "font-normal" : "font-bold"
  );
  const content = (
    <>
      <TeamLogo url={team.logoUrl} abbreviation={abbreviation} className={fill === "drained" ? "grayscale" : undefined} />
      <span className="min-w-0 flex-1 font-display text-xl leading-none">
        {isPick && <span className="sr-only">Pick: </span>}
        <span className="sr-only">{team.name}</span>
        <span aria-hidden className="@2xs:hidden">{abbreviation}</span>
        <span aria-hidden className="hidden truncate @2xs:block">{team.name}</span>
      </span>
      {selected && <Check aria-hidden className="size-5 shrink-0" />}
      {score !== null && <span className="shrink-0 text-right font-display text-xl tabular-nums">{score}</span>}
    </>
  );
  if (!onSelect) return <div className={className} style={style}>{content}</div>;
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(className, "focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed")}
      style={style}
    >
      {content}
    </button>
  );
}
