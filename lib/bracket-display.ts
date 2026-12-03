import type { Team } from "@/db/types";
import type { CfpSlot } from "@/lib/cfp";
import { placeholderLabel, type BracketSlotView, type SeasonBracket } from "@/lib/season-bracket";
import type { SlotWinners } from "@/lib/user-bracket";

export type Side = { team: Team; predicted: boolean } | { placeholder: string };

// A side with no team yet, shown as a drained row with words.
export function placeholderTeam(label: string): Team {
  return {
    id: `placeholder:${label}`, name: label, abbreviation: label, mascot: "", conference: "", division: "",
    primaryColor: "currentColor", secondaryColor: "currentColor", logoUrl: "", location: null
  };
}

// The two sides of a slot's card. Real teams win; an unknown side shows the shown player's predicted
// team (their pick in the feeding game), else words saying who will be there.
export function slotSides(bracket: SeasonBracket, view: BracketSlotView, winners: SlotWinners | null): [Side, Side] {
  const bySlot = new Map(bracket.slots.map((s) => [s.slot, s]));
  const side = (i: 0 | 1): Side => {
    const e = view.entrants[i];
    if ("team" in e) return { team: bracket.teams[e.team], predicted: false };
    const feeder = bySlot.get(e.winnerOf as CfpSlot);
    const actual = feeder?.game.isComplete ? feeder.game.winningTeamId : null;
    if (actual) {
      const team = [feeder!.game.homeTeam, feeder!.game.awayTeam].find((t) => t?.id === actual) ?? bracket.teams[actual];
      if (team) return { team, predicted: false };
    }
    const guess = winners?.[e.winnerOf as CfpSlot];
    const team = guess ? [...bracket.slots.flatMap((s) => [s.game.homeTeam, s.game.awayTeam]), ...Object.values(bracket.teams)].find((t) => t?.id === guess) : null;
    if (team) return { team, predicted: true };
    return { placeholder: placeholderLabel(bracket, view.slot, i) };
  };
  return [side(0), side(1)];
}
