import test from "node:test";
import assert from "node:assert/strict";
import { getPickStatus, getTint, orderSides, hasResult, pickNotShown, shouldShowScore } from "@/components/game-card/card-logic";
import { getDisplayGame } from "@/components/game-card/display-game";

const [A, B, C] = ["A", "B", "C"].map((id) => ({ id })) as any[];
const g = (o: object = {}) => ({ isComplete: false, winningTeamId: null, ...o }) as any;
const final = (w: string | null) => g({ isComplete: true, winningTeamId: w });

test("pick status: not started, live, and a final with no winner are all pending", () => {
  assert.equal(getPickStatus(g(), "A", []), "pending");
  assert.equal(getPickStatus(g({ liveStatus: "in_progress" }), "A", []), "pending");
  assert.equal(getPickStatus(final(null), "A", []), "pending");
  assert.equal(hasResult(final(null)), false);
});
test("pick status: final with a winner", () => {
  assert.equal(getPickStatus(final("A"), "A", []), "correct");
  assert.equal(getPickStatus(final("B"), "A", []), "incorrect");
});
test("pick status: eliminated team on an unplayed game is out; a final with no winner is not", () => {
  assert.equal(getPickStatus(g(), "A", ["A"]), "incorrect");
  assert.equal(getPickStatus(final(null), "A", ["A"]), "pending");
});
test("pick not in the matchup of a finished game is incorrect", () => {
  assert.equal(getPickStatus(final("B"), "C", []), "incorrect");
});

test("tint: pickable cards highlight only the selected team", () => {
  const o = { game: g(), isLeft: true, selectable: true, selectedTeamId: "A" };
  assert.equal(getTint({ ...o, teamId: "A" }), "selected");
  assert.equal(getTint({ ...o, teamId: "B" }), "white");
});
test("tint: undecided game keeps the picked team's color, no green or red", () => {
  const o = { isLeft: true, selectable: false, selectedTeamId: "A" };
  assert.equal(getTint({ ...o, game: g(), teamId: "A" }), "default");
  assert.equal(getTint({ ...o, game: final(null), teamId: "A" }), "default");
  assert.equal(getTint({ ...o, game: g({ liveStatus: "in_progress" }), teamId: "A" }), "default");
  assert.equal(getTint({ ...o, game: g(), teamId: "B" }), "white");
});
test("tint: decided game is green or red; no pick leaves the default", () => {
  const o = { isLeft: true, selectable: false, selectedTeamId: "A" };
  assert.equal(getTint({ ...o, game: final("A"), teamId: "A" }), "correct");
  assert.equal(getTint({ ...o, game: final("B"), teamId: "A" }), "incorrect");
  assert.equal(getTint({ game: final("B"), teamId: "A", isLeft: true, selectable: false }), "default");
});
test("tint: out pick is red on the left only", () => {
  const o = { game: g(), selectable: false, selectedTeamId: "A", forceIncorrectPick: true };
  assert.equal(getTint({ ...o, teamId: "A", isLeft: true }), "forced-incorrect");
  assert.equal(getTint({ ...o, teamId: "B", isLeft: false }), "white");
});

test("sides: the picked team moves left only when it is in the game", () => {
  assert.deepEqual(orderSides(A, B, "B", false).slice(0, 2), [B, A]);
  assert.deepEqual(orderSides(A, B, "A", false).slice(0, 2), [A, B]);
  assert.deepEqual(orderSides(A, B, "C", false).slice(0, 2), [A, B]);
  assert.deepEqual(orderSides(A, B, "B", true).slice(0, 2), [A, B]);
  assert.deepEqual(orderSides(A, B, undefined, false).slice(0, 2), [A, B]);
});
test("display game: a pick whose team missed the game shows the real final, TBD sides show the pick", () => {
  const real = Object.freeze({ id: "g", isComplete: true, homeTeam: A, awayTeam: B }) as any;
  assert.equal(getDisplayGame(real, C, A), real);
  const tbd = Object.freeze({ id: "g", isComplete: false, homeTeam: null, awayTeam: null }) as any;
  const d = getDisplayGame(tbd, C, A);
  assert.deepEqual([d.homeTeam!.id, d.awayTeam!.id], ["C", "A"]);
});

test("never shown: the pick note fires whenever the pick is not one of the shown teams", () => {
  assert.equal(pickNotShown(["A", "B"], "C"), true);
  assert.equal(pickNotShown(["A", "B"], "A"), false);
  assert.equal(pickNotShown(["A", null], "C"), true);
  assert.equal(pickNotShown([null, null], "C"), true);
});
test("score shows when final, or live/completed with both scores; null scores never show", () => {
  const s = (o: object) => shouldShowScore({ isComplete: false, liveStatus: null, homeTeamScore: 1, awayTeamScore: 2, ...o } as any);
  assert.equal(s({ isComplete: true }), true);
  assert.equal(s({ liveStatus: "in_progress" }), true);
  assert.equal(s({ liveStatus: "completed" }), true);
  assert.equal(s({ liveStatus: "scheduled" }), false);
  assert.equal(s({ liveStatus: "in_progress", homeTeamScore: null }), false);
});
test("out pick is red on the picked team wherever it sits", () => {
  const o = { game: g(), selectable: false, selectedTeamId: "A", forceIncorrectPick: true };
  assert.equal(getTint({ ...o, teamId: "A", isLeft: false }), "forced-incorrect");
  assert.equal(getTint({ ...o, teamId: "B", isLeft: true }), "white");
});
test("display game: swapped-in teams lose the real scores", () => {
  const live = Object.freeze({ id: "g", isComplete: false, homeTeam: A, awayTeam: B, homeTeamScore: 7, awayTeamScore: 3 }) as any;
  const d = getDisplayGame(live, C, A);
  assert.deepEqual([d.homeTeamScore, d.awayTeamScore], [null, null]);
  assert.deepEqual([live.homeTeamScore, live.awayTeamScore], [7, 3]);
  assert.equal(getDisplayGame(live, B, A).homeTeamScore, 7);
});

test("out labels name the points lost", async () => {
  const { outLabel, opponentOutLabel } = await import("@/components/game-card/card-logic");
  assert.equal(outLabel(3), "Out, 3 pts lost");
  assert.equal(outLabel(1), "Out, 1 pt lost");
  assert.equal(opponentOutLabel("Ohio State"), "Ohio State is out. Your pick can still win.");
});
