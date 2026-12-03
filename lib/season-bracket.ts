import type { Team, GameWithTeams } from "@/db/types";
import type { BracketSlot, CfpRound, SeasonConfig } from "@/lib/cfp";
import { getRound } from "@/lib/cfp";
import { toIdBracket } from "@/lib/user-bracket";

// Entrants carry team ids; `game` is the slot's game row (its teams may still be unknown).
export type BracketSlotView = BracketSlot & { round: CfpRound; game: GameWithTeams };
export type SeasonBracket = { season: number; slots: BracketSlotView[]; teams: Record<string, Team> };

export function buildSeasonBracket(input: {
  config: SeasonConfig | null;
  games: GameWithTeams[];
  teams: Team[];
}): { bracket: SeasonBracket; reason: null } | { bracket: null; reason: "no_bracket" | "not_set_up" } {
  const { config, games, teams } = input;
  if (!config || !config.bracket) return { bracket: null, reason: "no_bracket" };

  const idByName = new Map(teams.map((t) => [t.name, t.id]));
  let idBracket: BracketSlot[];
  try {
    idBracket = toIdBracket(config.bracket, idByName);
  } catch {
    return { bracket: null, reason: "not_set_up" };
  }
  const gameBySlot = new Map(games.filter((g) => g.cfpSlot !== null).map((g) => [g.cfpSlot, g]));
  const slots: BracketSlotView[] = [];
  for (const s of [...idBracket].sort((a, b) => a.slot - b.slot)) {
    const game = gameBySlot.get(s.slot);
    if (!game) return { bracket: null, reason: "not_set_up" };
    slots.push({ ...s, round: getRound(s.slot), game });
  }
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const bracketTeams: Record<string, Team> = {};
  for (const s of slots) {
    for (const e of s.entrants) if ("team" in e) bracketTeams[e.team] = teamById.get(e.team)!;
  }
  return { bracket: { season: config.season, slots, teams: bracketTeams }, reason: null };
}
