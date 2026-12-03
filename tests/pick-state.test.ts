import test from "node:test";
import assert from "node:assert/strict";
import { getPickState, groupPicks, opponentOut } from "@/lib/pick-state";
import { possibleEntrants, type ReachContext } from "@/lib/reach";
import { BRACKET } from "./fixtures/bracket";

const elim = (xs: string[]): ReachContext => ({ eliminatedTeamIds: xs, possible: null });

const game = (id: string, day: number, o: object = {}) => ({
  id,
  gameDate: `2025-12-${String(day).padStart(2, "0")}T18:00:00Z`,
  isComplete: false,
  winningTeamId: null as string | null,
  cfpSlot: null as number | null,
  ...o
});
const done = (w: string | null) => ({ isComplete: true, winningTeamId: w });

test("pending: alive, unless the picked team lost a CFP game and this is a CFP game", () => {
  assert.equal(getPickState(game("1", 20), "x", elim(["x"])), "alive");
  assert.equal(getPickState(game("1", 20, { cfpSlot: 5 }), "x", elim([])), "alive");
  assert.equal(getPickState(game("1", 20, { cfpSlot: 5 }), "x", elim(["x"])), "dead");
});
test("finished: winner decides, and no winner yet is neither right nor wrong", () => {
  assert.equal(getPickState(game("1", 20, done("x")), "x", elim(["x"])), "correct");
  assert.equal(getPickState(game("1", 20, done("y")), "x", elim([])), "incorrect");
  assert.equal(getPickState(game("1", 20, done(null)), "x", elim([])), "undecided");
});
test("alive first, dead next, finished last; each by date, then id; input untouched", () => {
  const p = (g: ReturnType<typeof game>, winningTeamId = "x") => ({ game: g, winningTeamId });
  const picks = Object.freeze([
    p(game("f2", 21, done("y"))),
    p(game("f1", 20, done("x"))),
    p(game("f3", 22, done(null))),
    p(game("d1", 10, { cfpSlot: 5 }), "out"),
    p(game("a3", 30)),
    p(game("b", 25)),
    p(game("a", 25))
  ]);
  const g = groupPicks([...picks], elim(["out"]));
  const ids = (xs: { game: { id: string } }[]) => xs.map((x) => x.game.id);
  assert.deepEqual([ids(g.alive), ids(g.dead), ids(g.finished)], [["a", "b", "a3"], ["d1"], ["f1", "f2", "f3"]]);
  assert.equal(picks[0].game.id, "f2");
});
test("a Date and an ISO string compare as the same instant", () => {
  const later = { game: { ...game("a", 1), gameDate: new Date("2025-12-31T00:30:00Z") }, winningTeamId: "x" };
  const sooner = { game: game("b", 30), winningTeamId: "x" };
  assert.deepEqual(groupPicks([later, sooner], elim([])).alive.map((x) => x.game.id), ["b", "a"]);
});

test("with a bracket, a pick is dead when its team cannot reach the slot", () => {
  const ctx: ReachContext = { eliminatedTeamIds: [], possible: possibleEntrants(BRACKET, { 1: "B", 5: "B" }) };
  assert.equal(getPickState(game("g", 20, { cfpSlot: 9 }), "A", ctx), "dead");
  assert.equal(getPickState(game("g", 20, { cfpSlot: 9 }), "C", ctx), "alive");
  assert.equal(getPickState(game("g", 20, { cfpSlot: 10 }), "C", ctx), "dead");
  assert.equal(getPickState(game("g", 20), "A", { ...ctx, eliminatedTeamIds: ["A"] }), "alive");
});
test("opponentOut: pending slot game, opponent cannot reach it, winner can", () => {
  const ctx: ReachContext = { eliminatedTeamIds: [], possible: possibleEntrants(BRACKET, { 1: "B", 5: "B" }) };
  const slot9 = game("g", 20, { cfpSlot: 9 });
  assert.equal(opponentOut(slot9, { winningTeamId: "C", losingTeamId: "A" }, ctx), true);
  assert.equal(opponentOut(slot9, { winningTeamId: "C", losingTeamId: "B" }, ctx), false);
  assert.equal(opponentOut(game("b", 20), { winningTeamId: "C", losingTeamId: "A" }, ctx), false);
  assert.equal(opponentOut({ ...slot9, ...done("C") }, { winningTeamId: "C", losingTeamId: "A" }, ctx), false);
});
