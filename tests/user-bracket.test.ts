import test from "node:test";
import assert from "node:assert/strict";
import { getSeasonConfig } from "@/config/seasons";
import { resolveMatchups, type CfpRound } from "@/lib/cfp";
import * as ub from "@/lib/user-bracket";

const b = getSeasonConfig(2025)!.bracket!;
const full = { 1: "Alabama", 2: "Miami", 3: "Ole Miss", 4: "Oregon", 5: "Miami", 6: "Oregon", 7: "Indiana",
  8: "Ole Miss", 9: "Miami", 10: "Indiana", 11: "Indiana" } as const;

test("one tap fills the next round", () => {
  const r = ub.applyBracketPick(b, {}, 2, "Miami");
  assert.ok(r.ok);
  assert.deepEqual(resolveMatchups(b, r.winners)[5], ["Ohio State", "Miami"]);
  assert.equal(ub.nextSlot(b, 2), 5);
  assert.equal(ub.nextSlot(b, 11), null);
});
test("a later pick that no longer fits is cleared and named, never silently", () => {
  const r = ub.applyBracketPick(b, full, 2, "Texas A&M");
  assert.ok(r.ok);
  assert.deepEqual(r.cleared, [{ slot: 5, team: "Miami", because: 2 }, { slot: 9, team: "Miami", because: 2 },
    { slot: 11, team: "Indiana", because: 2 }]);
  assert.equal(r.winners[10], "Indiana");
  assert.equal(ub.clearedPickMessage(r.cleared[0], "Miami"),
    "Your Quarterfinal pick Miami was removed because you changed your First Round pick.");
});
test("a later pick that still fits stays; its loser follows the new matchup", () => {
  const w = { 2: "Miami", 5: "Ohio State" } as const;
  const r = ub.applyBracketPick(b, w, 2, "Texas A&M");
  assert.ok(r.ok);
  assert.deepEqual([r.cleared, r.winners[5], ub.pickedLoser(b, r.winners, 5)], [[], "Ohio State", "Texas A&M"]);
});
test("refusals", () => {
  assert.deepEqual(ub.applyBracketPick(b, {}, 5, "Ohio State"), { ok: false, code: "not_ready" });
  assert.deepEqual(ub.applyBracketPick(b, { 2: "Miami" }, 5, "Georgia"), { ok: false, code: "not_playing" });
});
test("same pick twice changes nothing", () => {
  const r = ub.applyBracketPick(b, full, 2, "Miami");
  assert.ok(r.ok);
  assert.deepEqual([r.winners, r.cleared], [full, []]);
});
test("prune keeps a consistent bracket and drops the rest in slot order", () => {
  assert.deepEqual(ub.pruneBracket(b, full).removed, []);
  assert.deepEqual(ub.pruneBracket(b, { 5: "Miami", 9: "Miami" }).removed, [{ slot: 5, team: "Miami" }, { slot: 9, team: "Miami" }]);
});
test("ids work the same as names", () => {
  const ids = new Map(getSeasonConfig(2025)!.teams.map((t) => [t, `id:${t}`]));
  const r = ub.applyBracketPick(ub.toIdBracket(b, ids), {}, 2, "id:Miami");
  assert.ok(r.ok);
  assert.throws(() => ub.toIdBracket(b, new Map()), /Oklahoma/);
});
test("tree order pairs each game with the ones that feed it", () => {
  assert.deepEqual(ub.bracketTreeColumns(b), [[2, 3, 4, 1], [5, 8, 6, 7], [9, 10], [11]]);
});
test("round words", () => {
  assert.deepEqual(["first", "quarterfinal", "semifinal", "championship"].map((r) => ub.roundHeading(r as CfpRound)),
    ["First round", "Quarterfinals", "Semifinals", "Championship"]);
});
