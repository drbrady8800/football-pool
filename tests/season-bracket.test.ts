import test from "node:test";
import assert from "node:assert/strict";
import { getSeasonConfig } from "@/config/seasons";
import type { GameWithTeams, Team } from "@/db/types";
import { buildSeasonBracket, placeholderLabel, playerBracket } from "@/lib/season-bracket";

const config = getSeasonConfig(2025)!;
const teams = config.teams.map((name) => ({ id: `t:${name}`, name }) as Team);
const rows = (): GameWithTeams[] =>
  config.bracket!.map((s) => ({ id: `g${s.slot}`, cfpSlot: s.slot, homeTeam: null, awayTeam: null, homeTeamId: null, awayTeamId: null }) as unknown as GameWithTeams);

test("builds 11 slots in order with ids and games", () => {
  const r = buildSeasonBracket({ config, games: rows(), teams });
  assert.ok(r.bracket);
  assert.deepEqual(r.bracket.slots.map((s) => s.slot), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(r.bracket.slots[4].entrants, [{ team: "t:Ohio State" }, { winnerOf: 2 }]);
  assert.equal(r.bracket.slots[4].game.id, "g5");
  assert.equal(Object.keys(r.bracket.teams).length, 12);
});
test("missing game row or team row is not set up; no config or bracket is no_bracket", () => {
  assert.equal(buildSeasonBracket({ config, games: rows().filter((g) => g.cfpSlot !== 9), teams }).reason, "not_set_up");
  assert.equal(buildSeasonBracket({ config, games: rows(), teams: teams.filter((t) => t.name !== "Oklahoma") }).reason, "not_set_up");
  assert.equal(buildSeasonBracket({ config: { ...config, bracket: null }, games: rows(), teams }).reason, "no_bracket");
  assert.equal(buildSeasonBracket({ config: null, games: rows(), teams }).reason, "no_bracket");
});

test("a player's bracket by slot, and placeholder words", () => {
  const withTeams = rows().map((g) =>
    g.cfpSlot === 2 ? ({ ...g, homeTeam: { name: "Texas A&M" }, awayTeam: { name: "Miami" } } as unknown as GameWithTeams) : g);
  const { bracket } = buildSeasonBracket({ config, games: withTeams, teams });
  assert.ok(bracket);
  assert.deepEqual(playerBracket(bracket, [{ gameId: "g2", winningTeamId: "t:Miami" }, { gameId: "g5", winningTeamId: "t:Ohio State" },
    { gameId: "bowl", winningTeamId: "t:Navy" }]), { 2: "t:Miami", 5: "t:Ohio State" });
  assert.equal(placeholderLabel(bracket, 5, 1), "Winner of Texas A&M vs Miami");
  assert.equal(placeholderLabel(bracket, 6, 1), "Winner of First Round game 4");
  assert.equal(placeholderLabel(bracket, 5, 0), "Ohio State");
});

test("seeds map team id to its CFP seed", () => {
  const { bracket } = buildSeasonBracket({ config, games: rows(), teams });
  assert.equal(bracket!.seeds["t:Indiana"], 1);
  assert.equal(bracket!.seeds["t:James Madison"], 12);
  assert.equal(Object.keys(bracket!.seeds).length, 12);
});
