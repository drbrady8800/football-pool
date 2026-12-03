import { Trophy } from "lucide-react";

import { TeamLogo } from "@/components/game-card/team-logo";
import type { Team } from "@/db/types";
import { cn } from "@/lib/utils";

// The champion: a player's pick, or the real winner once the title game is final. Result colour is the green/red edge.
export function ChampionBand({ title, team, result }: { title: string; team: Team; result: "correct" | "incorrect" | null }) {
  return (
    <section
      aria-label={title}
      className={cn("flex items-center gap-4 rounded-card border border-l-8 bg-card p-4 text-card-foreground",
        result === "correct" && "border-l-turf", result === "incorrect" && "border-l-miss")}
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-base"><Trophy aria-hidden className="size-4 shrink-0" />{title}</p>
        <p className="font-display text-4xl font-bold leading-tight">{team.name}</p>
        {result && <p className={cn("text-sm font-bold", result === "correct" ? "text-turf" : "text-miss")}>{result === "correct" ? "Won the title" : "Did not win the title"}</p>}
      </div>
      <TeamLogo url={team.logoUrl} abbreviation={team.abbreviation} className="size-16" />
    </section>
  );
}
