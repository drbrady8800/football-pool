import test from "node:test";
import assert from "node:assert/strict";
import * as s from "@/lib/scoring";
import { hasSpread } from "@/lib/utils";
import type { Standing } from "@/lib/types";
import { seasonData } from "./fixtures/bracket";

const game = (id: string, o: Partial<s.ScoringGame> = {}): s.ScoringGame => ({
  id, name: "Some Bowl", gameDate: `2025-12-${id.padStart(2, "0")}T18:00:00Z`, isComplete: true,
  homeTeamId: `h${id}`, awayTeamId: `a${id}`, winningTeamId: `h${id}`,
  homeTeamScore: 20, awayTeamScore: 10, cfpSlot: null, pointValue: 1, ...o
});
const pick = (userId: string, gameId: string, winningTeamId: string, pointsEarned: number | null = null) =>
  ({ userId, gameId, winningTeamId, pointsEarned });
const users = [{ id: "u1", name: "Zed" }, { id: "u2", name: "Amy" }];
const CHAMP = "College Football Playoff National Championship";
const by = (r: ReturnType<typeof s.computeStandings>, id: string) => r.find((x) => x.userId === id)!;

test("eliminated: only losers of completed CFP games; null names, teams and winners are safe", () => {
  const n = "College Football Playoff First Round";
  assert.deepEqual(s.getEliminatedTeamIds([
    game("1", { name: n, cfpSlot: 1 }), game("2"), game("3", { name: null }),
    game("4", { name: n, cfpSlot: 1, isComplete: false }), game("5", { name: n, cfpSlot: 1, winningTeamId: null }),
    game("6", { name: n, cfpSlot: 1, awayTeamId: null })
  ]), ["a1"]);
});

test("tiebreak tiers: closest 4 (shared), within 5 → 3, within 10 → 2, else 0", () => {
  const r = s.getTiebreakResults(
    [["a", 52], ["b", 48], ["c", 55], ["d", 60], ["e", 61]].map(([userId, score]) => ({ userId, score }) as { userId: string; score: number }), 50);
  assert.deepEqual(["a", "b", "c", "d", "e"].map((k) => r[k].points), [4, 4, 3, 2, 0]);
  assert.equal(r.c.difference, 5);
  assert.deepEqual(s.getTiebreakResults([], 50), {});
});

test("championship total is null until complete", () => {
  assert.equal(s.getChampionshipTotal([game("1", { name: CHAMP, cfpSlot: 11, pointValue: 4, isComplete: false })]), null);
  assert.equal(s.getChampionshipTotal([game("1", { name: CHAMP, cfpSlot: 11, pointValue: 4 })]), 30);
});

test("max points: pending live picks, plus 4 while the final total is open", () => {
  const pendingPicks = [{ winningTeamId: "x", pointValue: 4, cfpSlot: null }, { winningTeamId: "dead", pointValue: 3, cfpSlot: null }];
  const reach = { eliminatedTeamIds: ["dead"], possible: null };
  assert.equal(s.getMaxPoints({ currentPoints: 10, pendingPicks, reach, tiebreakOpen: true }), 18);
  assert.equal(s.getMaxPoints({ currentPoints: 10, pendingPicks: [], reach, tiebreakOpen: false }), 10);
});

test("standings: stored points, pending max, other-season picks ignored, pickless users omitted", () => {
  const r = s.computeStandings({
    users: [...users, { id: "u3", name: "None" }],
    games: [game("1"), game("2", { isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2"), pick("u2", "1", "a1", 0), pick("u2", "old", "x", 4)],
    scorePredictions: []
  });
  assert.deepEqual(r.map((x) => [x.userId, x.points, x.totalPicks, x.maxPoints, x.predictionDifference]),
    [["u1", 1, 1, 2, 100], ["u2", 0, 1, 0, 100]]);
});

test("an exact tiebreaker guess wins the tie; a full tie orders by name", () => {
  const data = {
    users, games: [game("1", { name: CHAMP, cfpSlot: 11, pointValue: 4 }), game("2")],
    picks: [pick("u1", "1", "h1", 4), pick("u2", "1", "h1", 4), pick("u2", "2", "a2", 0)],
    scorePredictions: [{ userId: "u1", score: 30 }]
  };
  const r = s.computeStandings(data);
  assert.deepEqual([r[0].userId, r[0].points, r[0].predictionPoints, r[0].predictionDifference], ["u1", 8, 4, 0]);
  const equal = (userId: string, name: string, predictionDifference: number) =>
    ({ userId, name, points: 5, totalPicks: 1, predictionPoints: 0, predictionDifference });
  assert.ok(s.compareStandings(equal("u1", "Zed", 0), equal("u2", "Amy", 3)) < 0);
  assert.ok(s.compareStandings(equal("u1", "Zed", 3), equal("u2", "Amy", 3)) > 0);
});

test("numGames counts the first N completed games; later completed games become pending", () => {
  const data = {
    users, games: [game("1"), game("2"), game("3")],
    picks: ["1", "2", "3"].map((g) => pick("u1", g, `h${g}`, 1)), scorePredictions: []
  };
  const one = by(s.computeStandings(data, { numGames: 1 }), "u1");
  assert.deepEqual([one.points, one.maxPoints], [1, 3]);
  assert.equal(by(s.computeStandings(data, { numGames: 99 }), "u1").points, 3);
});

test("hypothetical: adds pending winners, ignores completed games, applies totalScore, omits maxPoints", () => {
  const r = by(s.computeStandings({
    users, games: [game("1"), game("2", { name: CHAMP, cfpSlot: 11, pointValue: 4, isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2")],
    scorePredictions: [{ userId: "u1", score: 44 }]
  }, { hypothetical: { winners: { "1": "h1", "2": "h2" }, totalScore: 50 } }), "u1");
  assert.deepEqual([r.points, r.totalPicks, r.predictionPoints, r.maxPoints], [9, 2, 4, undefined]);
});

test("extra: hypothetical totalScore of 0 is honoured, not replaced by the real total", () => {
  const r = by(s.computeStandings({
    users, games: [game("1", { name: CHAMP, cfpSlot: 11, pointValue: 4 }), game("2", { isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 4)], scorePredictions: [{ userId: "u1", score: 30 }]
  }, { hypothetical: { winners: {}, totalScore: 0 } }), "u1");
  assert.deepEqual([r.predictionPoints, r.predictionDifference], [4, 30]);
});

test("extra: the +4 tiebreak allowance only while open", () => {
  const reach = { eliminatedTeamIds: [], possible: null };
  assert.equal(s.getMaxPoints({ currentPoints: 0, pendingPicks: [], reach, tiebreakOpen: true }), 4);
  assert.equal(s.getMaxPoints({ currentPoints: 0, pendingPicks: [], reach, tiebreakOpen: false }), 0);
});

test("extra: hypothetical totalPicks counts predicted games the user picked even when the pick loses", () => {
  const r = by(s.computeStandings({
    users, games: [game("1"), game("2", { isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2")], scorePredictions: []
  }, { hypothetical: { winners: { "2": "a2" } } }), "u1");
  assert.deepEqual([r.points, r.totalPicks], [1, 2]);
});

// ---- fix round 1: pin every rule ----
const tp = (userId: string, score: number) => ({ userId, score });
const T0 = Date.parse("2025-12-01T18:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

test("numGames that is not a positive number means no limit", () => {
  const data = {
    users, games: [game("1"), game("2"), game("3", { isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2", 1), pick("u1", "3", "h3")], scorePredictions: []
  };
  const expected = s.computeStandings(data);
  assert.equal(expected.length, 1);
  assert.equal(expected[0].points, 2);
  for (const n of [0, Number.NaN, -1, null as unknown as number]) {
    assert.deepEqual(s.computeStandings(data, { numGames: n }), expected);
  }
});

test("hypothetical without totalScore falls back to the real championship total once complete", () => {
  const data = {
    users, games: [game("1", { name: CHAMP, cfpSlot: 11, pointValue: 4 })], picks: [pick("u1", "1", "h1", 4)],
    scorePredictions: [tp("u1", 30)]
  };
  const r = by(s.computeStandings(data, { hypothetical: { winners: {} } }), "u1");
  assert.deepEqual([r.points, r.predictionPoints, r.predictionDifference], [8, 4, 0]);
});

test("hypothetical without totalScore awards nothing while the championship is incomplete", () => {
  const r = by(s.computeStandings({
    users, games: [game("1"), game("2", { name: CHAMP, cfpSlot: 11, pointValue: 4, isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 1)], scorePredictions: [tp("u1", 30)]
  }, { hypothetical: { winners: {} } }), "u1");
  assert.deepEqual([r.points, r.predictionPoints, r.predictionDifference], [1, 0, 100]);
});

test("several guesses by one user: the worst guess is the one that counts, in any input order", () => {
  for (const preds of [[tp("u1", 50), tp("u1", 70), tp("u2", 48)], [tp("u1", 70), tp("u2", 48), tp("u1", 50)]]) {
    const copy = JSON.parse(JSON.stringify(preds));
    const r = s.getTiebreakResults(preds, 50);
    assert.deepEqual(r.u1, { points: 0, difference: 20 });
    assert.deepEqual(r.u2, { points: 3, difference: 2 });
    assert.deepEqual(preds, copy);
  }
});

test("computeStandings returns the final ranking, not input order", () => {
  const r = s.computeStandings({
    users: [{ id: "u1", name: "A" }, { id: "u2", name: "B" }, { id: "u3", name: "C" }],
    games: [game("1")],
    picks: [pick("u1", "1", "h1", 1), pick("u2", "1", "h1", 2), pick("u3", "1", "h1", 3)], scorePredictions: []
  });
  assert.deepEqual(r.map((x) => x.userId), ["u3", "u2", "u1"]);
});

test("tiebreak tier boundaries: 4,5 -> 3; 6,9,10 -> 2; 11 -> 0", () => {
  const r = s.getTiebreakResults([tp("z", 50), tp("d4", 54), tp("d5", 55), tp("d6", 56), tp("d9", 59), tp("d10", 60), tp("d11", 61)], 50);
  assert.deepEqual(["z", "d4", "d5", "d6", "d9", "d10", "d11"].map((k) => r[k].points), [4, 3, 3, 2, 2, 2, 0]);
});

test("numGames takes the first N by date even when games are listed out of order", () => {
  const r = by(s.computeStandings({
    users, games: [game("3"), game("1"), game("2")],
    picks: ["1", "2", "3"].map((g) => pick("u1", g, `h${g}`, 1)), scorePredictions: []
  }, { numGames: 1 }), "u1");
  assert.equal(r.points, 1);
});

const cutoffFixture = () => {
  const g = (id: string, ms: number, o: Partial<s.ScoringGame> = {}) =>
    game(id, { gameDate: iso(ms), ...o });
  const open = { isComplete: false, winningTeamId: null };
  return {
    users,
    games: [
      g("H", T0 - 86400000), g("A", T0), g("D", T0), g("B", T0 + 1000), g("C", T0 + 1001),
      g("E", T0 - 3600000, open), g("F", T0 + 86400000, open), g("G", T0 + 2 * 86400000)
    ],
    picks: ["H", "A", "D", "B", "C"].map((id) => pick("u1", id, `h${id}`, 1))
      .concat([pick("u1", "E", "hE", null), pick("u1", "F", "hF", null), pick("u1", "G", "hG", 1)]),
    scorePredictions: []
  };
};

test("cutoff counts completed games up to Nth kickoff + 1000 ms inclusive (incl. same-kickoff games)", () => {
  const r = by(s.computeStandings(cutoffFixture(), { numGames: 2 }), "u1");
  // H, A, D (same kickoff as A) and B (exactly at cutoff) count; C (+1001 ms), G (later) do not
  assert.equal(r.points, 4);
  assert.equal(r.totalPicks, 4);
});

test("pending under numGames: games at or after the cutoff, completed or not; earlier ones excluded", () => {
  const r = by(s.computeStandings(cutoffFixture(), { numGames: 2 }), "u1");
  // pending = B (at cutoff), C, F, G; not E (incomplete but before cutoff), not H/A/D. 4 + 4 pending (no guess, so no tiebreak allowance)
  assert.equal(r.maxPoints, 8);
});

test("eliminations come from all games, not just counted ones", () => {
  const r = by(s.computeStandings({
    users,
    games: [
      game("1"),
      game("2", { name: "College Football Playoff First Round", cfpSlot: 1, homeTeamId: "x", awayTeamId: "w", winningTeamId: "w" }),
      game("3", { isComplete: false, winningTeamId: null })
    ],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "3", "x")], scorePredictions: []
  }, { numGames: 1 }), "u1");
  assert.equal(r.maxPoints, 1);
});

test("eliminated: the home team loses when the away team wins; a null home team is safe", () => {
  const n = "College Football Playoff First Round";
  assert.deepEqual(s.getEliminatedTeamIds([game("1", { name: n, cfpSlot: 1, homeTeamId: "h", awayTeamId: "a", winningTeamId: "a" })]), ["h"]);
  assert.deepEqual(s.getEliminatedTeamIds([game("1", { name: n, cfpSlot: 1, homeTeamId: null, awayTeamId: "a", winningTeamId: "w" })]), ["a"]);
});

test("eliminated entries keep duplicates", () => {
  const n = "College Football Playoff First Round";
  const twice = [game("1", { name: n, cfpSlot: 1, homeTeamId: "t", awayTeamId: "w1", winningTeamId: "w1" }), game("2", { name: n, cfpSlot: 1, homeTeamId: "t", awayTeamId: "w2", winningTeamId: "w2" })];
  assert.deepEqual(s.getEliminatedTeamIds(twice), ["t", "t"]);
});

test("a user with picks only on pending games is listed at 0, with or without a hypothetical", () => {
  const data = {
    users, games: [game("1"), game("2", { isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 1), pick("u2", "2", "h2")], scorePredictions: []
  };
  assert.deepEqual(s.computeStandings(data).map((x) => [x.userId, x.points]), [["u1", 1], ["u2", 0]]);
  assert.deepEqual(s.computeStandings(data, { hypothetical: { winners: { "2": "h2" } } }).map((x) => x.userId), ["u2", "u1"]);
});

test("hypothetical totalPicks ignores unknown games and games without a pick; a differing pick adds a pick but no points", () => {
  const open = { isComplete: false, winningTeamId: null };
  const r = by(s.computeStandings({
    users, games: [game("1"), game("2", open), game("3", open)],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2")], scorePredictions: []
  }, { hypothetical: { winners: { zzz: "x", "3": "h3", "2": "a2" } } }), "u1");
  assert.deepEqual([r.points, r.totalPicks], [1, 2]);
});

test("tiebreak is season-wide under numGames: championship outside the counted set, closest guess from pickless users", () => {
  const r = by(s.computeStandings({
    users, games: [game("1"), game("10", { name: CHAMP, cfpSlot: 11, pointValue: 4 })],
    picks: [pick("u1", "1", "h1", 1)], scorePredictions: [tp("u1", 20), tp("u2", 30)]
  }, { numGames: 1 }), "u1");
  assert.deepEqual([r.points, r.predictionPoints, r.predictionDifference], [3, 2, 10]);
});

test("maxPoints includes the tiebreak points already earned", () => {
  const r = by(s.computeStandings({
    users, games: [game("1", { name: CHAMP, cfpSlot: 11, pointValue: 4 }), game("2", { isComplete: false, winningTeamId: null })],
    picks: [pick("u1", "1", "h1", 4), pick("u1", "2", "h2")], scorePredictions: [tp("u1", 30)]
  }), "u1");
  assert.deepEqual([r.points, r.maxPoints], [8, 9]);
});

test("pointsEarned: numeric strings sum as numbers; null counts 0", () => {
  const r = by(s.computeStandings({
    users, games: [game("1"), game("2"), game("3")],
    picks: [pick("u1", "1", "h1", "2" as unknown as number), pick("u1", "2", "h2", null), pick("u1", "3", "h3", 1)],
    scorePredictions: []
  }), "u1");
  assert.equal(r.points, 3);
});

test("names never decide scoring: slot and point value do", () => {
  assert.equal(s.getChampionshipTotal([game("1", { name: CHAMP })]), null);
  assert.deepEqual(s.getEliminatedTeamIds([game("1", { name: "College Football Playoff First Round" })]), []);
  const r = s.computeStandings({
    users, games: [game("1"), game("2", { isComplete: false, winningTeamId: null, name: "Odd Bowl", pointValue: 5 })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2")], scorePredictions: []
  }, { hypothetical: { winners: { "2": "h2" } } });
  assert.equal(by(r, "u1").points, 6);
});

test("before any game completes, everyone with a pick is listed at 0 with a max", () => {
  const r = s.computeStandings({
    users: [...users, { id: "u3", name: "None" }],
    games: [game("1", { isComplete: false, winningTeamId: null, pointValue: 2 })],
    picks: [pick("u1", "1", "h1"), pick("u2", "1", "a1")], scorePredictions: []
  });
  assert.deepEqual(r.map((x) => [x.name, x.points, x.totalPicks, x.maxPoints]), [["Amy", 0, 0, 2], ["Zed", 0, 0, 2]]);
});

test("hasSpread: false when empty or all points equal, true otherwise", () => {
  const st = (points: number) => ({ points }) as Standing;
  assert.equal(hasSpread([]), false);
  assert.equal(hasSpread([st(3), st(3)]), false);
  assert.equal(hasSpread([st(3), st(4)]), true);
});

test("rank: players with equal points share it and the next rank is skipped, like the leaderboard", () => {
  const r = s.rankByPoints([["a", 9], ["b", 7], ["c", 7], ["d", 5]].map(([userId, points]) => ({ userId, points }) as { userId: string; points: number }));
  assert.deepEqual(r, { a: { rank: 1, tied: false }, b: { rank: 2, tied: true }, c: { rank: 2, tied: true }, d: { rank: 4, tied: false } });
  assert.deepEqual(s.rankByPoints([]), {});
});
test("ordinals", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 111].map(s.formatOrdinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "111th"]);
});
test("finish parts: winner, tied winner, non-winner, tied non-winner", () => {
  const text = (r: number, t: boolean, n: number) => Object.values(s.finishParts(r, t, n)).join("");
  assert.deepEqual(s.finishParts(1, false, 5), { prefix: "", ordinal: "1st", suffix: " of 5" });
  assert.deepEqual(s.finishParts(1, true, 5), { prefix: "Tied ", ordinal: "1st", suffix: " of 5" });
  assert.equal(text(3, false, 34), "3rd of 34");
  assert.equal(text(3, true, 34), "Tied 3rd of 34");
});

const slotPick = (userId: string, gameId: string, team: string, earned: number | null = null) => pick(userId, gameId, team, earned);

test("max points: a pending playoff pick counts only if its team can still win that game", () => {
  const data = seasonData({ results: { 1: "B", 2: "C", 3: "E", 4: "G", 5: "B", 6: "C", 7: "Q7", 8: "Q8" },
    picks: [slotPick("u1", "s9", "B"), slotPick("u1", "s11", "A"), slotPick("u1", "s10", "C"), slotPick("u1", "s5", "B", 2)] });
  assert.equal(by(s.computeStandings(data), "u1").maxPoints, 2 + 3);
});

test("max points: the tiebreaker's 4 only while the final total is unknown, and only with a guess", () => {
  const data = seasonData({ results: {}, picks: [slotPick("u1", "s1", "A"), slotPick("u2", "s1", "B")], scorePredictions: [{ userId: "u1", score: 50 }] });
  const r = s.computeStandings(data);
  assert.deepEqual([by(r, "u1").maxPoints, by(r, "u2").maxPoints], [1 + 4, 1]);
});

test("a finished game without a winner adds nothing and is not pending", () => {
  const r = s.computeStandings({ users, games: [game("1", { winningTeamId: null })], picks: [pick("u1", "1", "h1")], scorePredictions: [] });
  assert.equal(by(r, "u1").maxPoints, 0);
});

test("no bracket: elimination decides, as before", () => {
  const data = { ...seasonData({ results: { 1: "B" }, picks: [slotPick("u1", "s5", "A"), slotPick("u1", "s9", "Navy")] }), bracket: null };
  assert.equal(by(s.computeStandings(data), "u1").maxPoints, 3);
});

test("championship total needs both scores; predictedTotal is the guess or null", () => {
  assert.equal(s.getChampionshipTotal([game("1", { cfpSlot: 11, pointValue: 4, awayTeamScore: null })]), null);
  const r = s.computeStandings({ users, games: [game("1")], picks: [pick("u1", "1", "h1", 1), pick("u2", "1", "h1", 1)],
    scorePredictions: [{ userId: "u1", score: 52 }] });
  assert.deepEqual([by(r, "u1").predictedTotal, by(r, "u2").predictedTotal], [52, null]);
});
