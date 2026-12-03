import test from "node:test";
import assert from "node:assert/strict";
import * as sc from "@/lib/scenario";
import type { ScoringGame } from "@/lib/scoring";
import { seasonData } from "./fixtures/bracket";

const bowl = (id: string, o: Partial<ScoringGame> = {}): ScoringGame => ({
  id, name: "Some Bowl", gameDate: "2025-12-05T18:00:00Z", isComplete: false, homeTeamId: "h", awayTeamId: "a",
  winningTeamId: null, homeTeamScore: null, awayTeamScore: null, cfpSlot: null, pointValue: 1, ...o
});
const pick = (userId: string, gameId: string, winningTeamId: string, pointsEarned: number | null = null) =>
  ({ userId, gameId, winningTeamId, pointsEarned });
const RESULTS = { 1: "B", 2: "C", 3: "E", 4: "G", 5: "B", 6: "C", 7: "Q7", 8: "G" };
const base = seasonData({ results: RESULTS, bowls: [bowl("b1")] });

test("later playoff games get the teams the scenario sends there", () => {
  assert.deepEqual(sc.scenarioMatchups(base, {}).s9, ["B", "C"]);
  assert.deepEqual(sc.scenarioMatchups(base, { s9: "C" }).s11, ["C", null]);
  assert.deepEqual(sc.scenarioMatchups(base, {}).b1, ["h", "a"]);
  assert.equal(sc.scenarioMatchups(base, {}).s1, undefined);
});
test("changing an earlier pick removes later ones that no longer fit, and says which", () => {
  const r = sc.pruneScenario(base, { winners: { s9: "B", s10: "G", s11: "C" }, finalScore: null });
  assert.deepEqual(r.removed, [{ gameId: "s11", teamId: "C" }]);
  assert.deepEqual(r.scenario.winners, { s9: "B", s10: "G" });
});
test("a winner for a finished game, or a team not in the game, is dropped", () => {
  const r = sc.pruneScenario(base, { winners: { s1: "A", b1: "zz", s9: "A" }, finalScore: null });
  assert.deepEqual(r.scenario.winners, {});
  assert.equal(r.removed.length, 3);
});
test("a scenario winner scores every pick on that game the game's value, and nothing else changes", () => {
  const data = { ...base, picks: [pick("u1", "s9", "C"), pick("u2", "s9", "B"), pick("u1", "b1", "h")] };
  const out = sc.applyScenario(data, { winners: { s9: "C" }, finalScore: null });
  assert.deepEqual(out.picks.map((p) => p.pointsEarned), [3, 0, null]);
  assert.deepEqual(out.games.find((g) => g.id === "s9")!.winningTeamId, "C");
  assert.equal(out.games.find((g) => g.id === "s11")!.homeTeamId, "C");
  assert.equal(data.picks[0].pointsEarned, null);
});
test("the final's score only counts with the champion picked; then the tiebreaker works like the real one", () => {
  const data = { ...base, scorePredictions: [{ userId: "u1", score: 50 }], picks: [pick("u1", "b1", "h"), pick("u2", "b1", "a")] };
  const w = { s9: "C", s10: "G", s11: "C" };
  const tb = (finalScore: sc.Scenario["finalScore"], winners: Record<string, string>) =>
    sc.projectStandings(data, { winners, finalScore }).find((x) => x.userId === "u1")!.predictionPoints;
  assert.equal(tb({ home: 30, away: 20 }, w), 4);
  assert.equal(tb(null, w), 0);
  assert.equal(tb({ home: 30, away: 20 }, { s9: "C" }), 0);
});
test("projection: rank movement, clinched and eliminated, all about first place", () => {
  // u1 leads u2 by 1 and u3 by 6; only b1 (1 pt) and s9 (3 pts) are left; u2 picked both, u1 neither
  const lead = seasonData({
    results: { ...RESULTS, 9: "B", 10: "Q7", 11: "B" },
    bowls: [bowl("c1", { isComplete: true, winningTeamId: "h", pointValue: 1 }), bowl("b1")]
  });
  // slots 9-11 are decided in results; reopen s9 only
  const open = { ...lead, games: lead.games.map((g) => (g.id === "s9" ? { ...g, isComplete: false, winningTeamId: null, homeTeamScore: null, awayTeamScore: null } : g.id === "s11" ? { ...g, isComplete: false, winningTeamId: null, homeTeamScore: null, awayTeamScore: null } : g)) };
  const data = { ...open, picks: [pick("u1", "c1", "h", 10), pick("u2", "c1", "h", 9), pick("u3", "c1", "h", 4), pick("u2", "b1", "h"), pick("u2", "s9", "C")] };
  const p = sc.projectStandings(data, { winners: { b1: "h", s9: "C" }, finalScore: null });
  const m = Object.fromEntries(p.map((x) => [x.userId, [x.rank, x.move, x.outlook]]));
  assert.deepEqual(m, { u2: [1, 1, "clinched"], u1: [2, -1, "eliminated"], u3: [3, 0, "eliminated"] });
});
test("URL round trip; junk is dropped", () => {
  const s0 = { winners: { s9: "C", b1: "h" }, finalScore: { home: 30, away: 20 } };
  assert.deepEqual(sc.decodeScenario(sc.encodeScenario(s0), base), s0);
  assert.deepEqual(sc.decodeScenario(new URLSearchParams("w=nope.C_s9_._s10.G&fs=3-x"), base), { winners: { s10: "G" }, finalScore: null });
});
