import type { Team, GameWithTeams } from "@/db/types";
import type { BracketSlot, CfpRound, CfpSlot, SeasonConfig } from "@/lib/cfp";
import { getRound } from "@/lib/cfp";
import { roundLabel, toIdBracket, type SlotWinners } from "@/lib/user-bracket";

// Entrants carry team ids; `game` is the slot's game row (its teams may still be unknown).
export type BracketSlotView = BracketSlot & { round: CfpRound; game: GameWithTeams };
export type SeasonBracket = { season: number; slots: BracketSlotView[]; teams: Record<string, Team>; seeds: Record<string, number> }; // seeds: team id -> CFP seed (1-12)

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
  const seeds: Record<string, number> = {};
  for (const [name, seed] of Object.entries(config.seeds ?? {})) {
    const id = idByName.get(name);
    if (id !== undefined) seeds[id] = seed;
  }
  return { bracket: { season: config.season, slots, teams: bracketTeams, seeds }, reason: null };
}

// slot -> the team a player picked to win it (bowl picks have no slot and are ignored)
export function playerBracket(bracket: SeasonBracket, picks: { gameId: string; winningTeamId: string }[]): SlotWinners {
  const slotByGame = new Map(bracket.slots.map((s) => [s.game.id, s.slot]));
  const out: SlotWinners = {};
  for (const p of picks) {
    const slot = slotByGame.get(p.gameId);
    if (slot !== undefined) out[slot] = p.winningTeamId;
  }
  return out;
}

// What a not-yet-known side of a game says: "Winner of Texas A&M vs Miami", or "Winner of First Round game 2".
export function placeholderLabel(bracket: SeasonBracket, slot: CfpSlot, side: 0 | 1): string {
  const entrant = bracket.slots.find((s) => s.slot === slot)?.entrants[side];
  if (!entrant) return "To be decided";
  if ("team" in entrant) return bracket.teams[entrant.team]?.name ?? "To be decided";
  const feeder = bracket.slots.find((s) => s.slot === entrant.winnerOf);
  if (!feeder) return "To be decided";
  const { homeTeam, awayTeam } = feeder.game;
  if (homeTeam && awayTeam) return `Winner of ${homeTeam.name} vs ${awayTeam.name}`;
  const index = bracket.slots.filter((s) => s.round === feeder.round && s.slot <= feeder.slot).length;
  return `Winner of ${roundLabel(feeder.round)} game ${index}`;
}
