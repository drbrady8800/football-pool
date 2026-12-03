import test from "node:test";
import assert from "node:assert/strict";
import * as r from "@/lib/reach";
import { BRACKET } from "./fixtures/bracket";

test("sides list every team that could still get there, in bracket order", () => {
  const p = r.possibleEntrants(BRACKET, {});
  assert.deepEqual(p[5], [["Q5"], ["A", "B"]]);
  assert.deepEqual(p[9], [["Q5", "A", "B"], ["Q6", "C", "D"]]);
  assert.equal(p[11][0].length + p[11][1].length, 12);
});
test("a result narrows every side it feeds", () => {
  const p = r.possibleEntrants(BRACKET, { 1: "B", 5: "B" });
  assert.deepEqual([p[5][1], p[9][0]], [["B"], ["B"]]);
  assert.deepEqual(p[11][0], ["B", "Q6", "C", "D"]);
});
test("canWinSlot and pickReach: winner out, opponent out, both fine; without a bracket, elimination decides", () => {
  const ctx = { eliminatedTeamIds: ["A", "Q5"], possible: r.possibleEntrants(BRACKET, { 1: "B", 5: "B" }) };
  assert.equal(r.canWinSlot(ctx, "B", 9), true);
  assert.equal(r.canWinSlot(ctx, "A", 9), false);
  assert.equal(r.canWinSlot(ctx, "Navy", 11), false);
  assert.equal(r.canWinSlot(ctx, "C", 10), false);
  assert.equal(r.pickReach(ctx, 9, "Q5", "C"), "winner-out");
  assert.equal(r.pickReach(ctx, 9, "C", "Q5"), "opponent-out");
  assert.equal(r.pickReach(ctx, 9, "C", "B"), "possible");
  assert.equal(r.pickReach(ctx, 9, "B", "A"), "opponent-out");
  const flat = { eliminatedTeamIds: ["A"], possible: null };
  assert.deepEqual([r.canWinSlot(flat, "A", 9), r.canWinSlot(flat, "Navy", 9), r.pickReach(flat, 9, "C", "A")], [false, true, "opponent-out"]);
});
test("actual winners come from complete slotted games with a winner only", () => {
  const g = (cfpSlot: number | null, isComplete: boolean, winningTeamId: string | null) => ({ cfpSlot, isComplete, winningTeamId });
  assert.deepEqual(r.actualSlotWinners([g(1, true, "A"), g(2, false, "C"), g(3, true, null), g(null, true, "Z")]), { 1: "A" });
});
test("pruning keeps winners that play in their slot, slot by slot, and lists the rest", () => {
  assert.deepEqual(r.pruneWinners(BRACKET, { 1: "A", 5: "A", 9: "A", 11: "A" }), { winners: { 1: "A", 5: "A", 9: "A", 11: "A" }, dropped: [] });
  assert.deepEqual(r.pruneWinners(BRACKET, { 1: "B", 5: "A", 9: "A" }), { winners: { 1: "B" }, dropped: [5, 9] });
});
test("team bracket: names become ids; one unknown name means no bracket", () => {
  const ids = Object.fromEntries(["A", "B", "C", "D", "E", "F", "G", "H", "Q5", "Q6", "Q7", "Q8"].map((n) => [n, `id-${n}`]));
  const t = r.toTeamBracket(BRACKET, ids);
  assert.deepEqual(t.bracket![0].entrants, [{ team: "id-A" }, { team: "id-B" }]);
  assert.deepEqual(t.bracket![8].entrants, BRACKET[8].entrants);
  const { Q8: _, ...short } = ids;
  assert.deepEqual(r.toTeamBracket(BRACKET, short), { bracket: null, missing: ["Q8"] });
});
