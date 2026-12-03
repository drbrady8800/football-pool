import test from "node:test";
import assert from "node:assert/strict";
import { getSeasonConfig } from "@/config/seasons";
import { toIdBracket } from "@/lib/user-bracket";
import { resolveMatchups } from "@/lib/cfp";
import {
  parsePickSaveBody, pickProgress, replayPending, pickSaveMessage, planPickSave,
  type PickChoice, type SheetGame, type StoredPick
} from "@/lib/pick-sheet";

const config = getSeasonConfig(2025)!;
const bracket = toIdBracket(config.bracket!, new Map(config.teams.map((t) => [t, `t:${t}`])));
const games: SheetGame[] = [
  ...bracket.map((s) => {
    const [a, b] = s.entrants;
    return {
      id: `g${s.slot}`, cfpSlot: s.slot,
      homeTeamId: s.slot <= 4 && "team" in a ? a.team : null,
      awayTeamId: s.slot <= 4 && "team" in b ? b.team : null
    };
  }),
  { id: "b1", cfpSlot: null, homeTeamId: "t:Duke", awayTeamId: "t:Navy" }
];
const plan = (stored: StoredPick[], choices: PickChoice[]) => planPickSave({ bracket, games, stored, choices });
const site = (m: Record<string, [string, string]>): StoredPick[] =>
  Object.entries(m).map(([gameId, [w, l]]) => ({ gameId, winningTeamId: w, losingTeamId: l, source: "site" as const }));
const ok = (r: ReturnType<typeof plan>) => { assert.ok(r.ok); return r.plan; };

test("bowl: winner and loser from the game; a team not in it is refused", () => {
  const r = plan([], [{ gameId: "b1", winningTeamId: "t:Navy" }]);
  assert.deepEqual(r.ok && r.plan.upserts, [{ gameId: "b1", winningTeamId: "t:Navy", losingTeamId: "t:Duke" }]);
  assert.deepEqual(plan([], [{ gameId: "b1", winningTeamId: "t:Miami" }]), { ok: false, code: "not_playing", gameId: "b1" });
  assert.deepEqual(plan([], [{ gameId: "zz", winningTeamId: "t:Navy" }]), { ok: false, code: "unknown_game", gameId: "zz" });
});
test("one tap, then the next round in the same call", () => {
  const r = plan([], [{ gameId: "g2", winningTeamId: "t:Miami" }, { gameId: "g5", winningTeamId: "t:Miami" }]);
  assert.deepEqual(r.ok && r.plan.upserts.find((u) => u.gameId === "g5"), { gameId: "g5", winningTeamId: "t:Miami", losingTeamId: "t:Ohio State" });
  assert.deepEqual(plan([], [{ gameId: "g5", winningTeamId: "t:Ohio State" }]), { ok: false, code: "not_ready", gameId: "g5" });
});
test("changing a first-round pick deletes and names the later picks it fed, and re-points the loser of one that still fits", () => {
  const stored = site({ g2: ["t:Miami", "t:Texas A&M"], g5: ["t:Miami", "t:Ohio State"], g9: ["t:Miami", "t:Ole Miss"], g8: ["t:Ole Miss", "t:Georgia"], g3: ["t:Ole Miss", "t:Tulane"] });
  const r = plan(stored, [{ gameId: "g2", winningTeamId: "t:Texas A&M" }]);
  assert.ok(r.ok);
  assert.deepEqual([r.plan.deletes, r.plan.cleared.map((c) => [c.gameId, c.team, c.because])], [["g5", "g9"], [["g5", "t:Miami", 2], ["g9", "t:Miami", 2]]]);
  const r2 = plan(site({ g2: ["t:Miami", "t:Texas A&M"], g5: ["t:Ohio State", "t:Miami"] }), [{ gameId: "g2", winningTeamId: "t:Texas A&M" }]);
  assert.deepEqual(r2.ok && r2.plan.upserts.find((u) => u.gameId === "g5")?.losingTeamId, "t:Texas A&M");
});
test("re-tapping: a CSV pick becomes a site pick; an unchanged site pick writes nothing", () => {
  const csv = [{ gameId: "b1", winningTeamId: "t:Navy", losingTeamId: "t:Duke", source: "csv" as const }];
  assert.equal(ok(plan(csv, [{ gameId: "b1", winningTeamId: "t:Navy" }])).upserts.length, 1);
  const same = [{ ...csv[0], source: "site" as const }];
  assert.deepEqual(ok(plan(same, [{ gameId: "b1", winningTeamId: "t:Navy" }])), { upserts: [], deletes: [], cleared: [], picks: same });
});
test("request body", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  assert.deepEqual(parsePickSaveBody({ score: 51 }), { choices: [], score: 51 });
  for (const bad of [null, {}, { score: 201 }, { score: -1 }, { score: 1.5 }, { score: "40" }, { choices: [] },
    { choices: [{ gameId: id, winningTeamId: "x" }] }, { choices: [{ gameId: id, winningTeamId: id }, { gameId: id, winningTeamId: id }] }])
    assert.equal(parsePickSaveBody(bad), null, JSON.stringify(bad));
});
test("progress and messages", () => {
  const g = Array.from({ length: 41 }, (_, i) => ({ id: `x${i}`, cfpSlot: null, homeTeamId: null, awayTeamId: null }));
  assert.equal(pickProgress(g, g.slice(0, 27).map((x) => ({ gameId: x.id }))).label, "27 of 41 picked");
  assert.equal(pickSaveMessage("locked"), "Picks are locked. The first game has started, so this pick was not saved.");
});
test("a stored pick that never fit is left alone: not deleted, not blamed, not turned into a site pick", () => {
  const stored: StoredPick[] = [
    { gameId: "g2", winningTeamId: "t:Texas A&M", losingTeamId: "t:Miami", source: "site" },
    { gameId: "g5", winningTeamId: "t:Miami", losingTeamId: "t:Ohio State", source: "csv" }
  ];
  const p = ok(plan(stored, [{ gameId: "g1", winningTeamId: games.find((g) => g.id === "g1")!.homeTeamId! }]));
  assert.deepEqual([p.deletes, p.cleared], [[], []]);
  assert.ok(p.picks.find((x) => x.gameId === "g5" && x.source === "csv"));
  const q = ok(plan(stored, [{ gameId: "g2", winningTeamId: "t:Texas A&M" }]));
  assert.deepEqual([q.deletes, q.cleared], [[], []]);
});
test("a CSV pick re-pointed without being chosen stays a CSV pick", () => {
  const stored: StoredPick[] = [
    { gameId: "g2", winningTeamId: "t:Miami", losingTeamId: "t:Texas A&M", source: "site" },
    { gameId: "g5", winningTeamId: "t:Ohio State", losingTeamId: "t:Miami", source: "csv" }
  ];
  const p = ok(plan(stored, [{ gameId: "g2", winningTeamId: "t:Texas A&M" }]));
  assert.deepEqual(p.upserts.find((u) => u.gameId === "g5"), { gameId: "g5", winningTeamId: "t:Ohio State", losingTeamId: "t:Texas A&M", source: "csv" });
  assert.equal(p.picks.find((x) => x.gameId === "g5")?.source, "csv");
});

test("replaying pending saves: a failed save drops out, the rest stay", () => {
  const base = { bracket, games, picks: [] as StoredPick[], score: null };
  const a = { choice: { gameId: "b1", winningTeamId: "t:Navy" } };
  const b = { choice: { gameId: "g2", winningTeamId: "t:Miami" } };
  const both = replayPending({ ...base, pending: [a, b, { score: 51 }] });
  assert.deepEqual([both.picks.map((p) => p.gameId), both.score], [["b1", "g2"], 51]);
  const onlyB = replayPending({ ...base, pending: [b] });
  assert.deepEqual(onlyB.picks.map((p) => p.gameId), ["g2"]);
});

import { sheetCompleteness } from "@/lib/pick-sheet";
test("sheetCompleteness: all bowls, every playoff slot and the tiebreaker, or it names what is missing", () => {
  const full: StoredPick[] = site({ b1: ["t:Navy", "t:Duke"] });
  const none = sheetCompleteness({ bracket, games, picks: full, score: null });
  assert.deepEqual([none.complete, none.missing.slots.length, none.missing.bowls, none.missing.tiebreaker], [false, 11, [], true]);
  assert.equal(sheetCompleteness({ bracket, games, picks: [], score: 40 }).missing.bowls[0], "b1");

  // a full bracket by always taking the first side
  let winners: Record<number, string> = {};
  const picks = [{ gameId: "b1", winningTeamId: "t:Navy" }];
  for (const s of [...bracket].sort((a, b) => a.slot - b.slot)) {
    const [a] = resolveMatchups(bracket, winners)[s.slot] as [string, string];
    winners = { ...winners, [s.slot]: a };
    picks.push({ gameId: `g${s.slot}`, winningTeamId: a });
  }
  const done = sheetCompleteness({ bracket, games, picks, score: 0 });
  assert.deepEqual([done.complete, done.missing.slots, done.picked], [true, [], 12]);
  assert.equal(sheetCompleteness({ bracket, games, picks, score: null }).complete, false);
  // a playoff pick that does not fit the player's own bracket does not count
  const bad = picks.map((p) => (p.gameId === "g1" ? { ...p, winningTeamId: "t:Miami" } : p));
  assert.equal(sheetCompleteness({ bracket, games, picks: bad, score: 0 }).complete, false);
  // a bowl pick for a team that is not in the game does not count
  assert.equal(sheetCompleteness({ bracket, games, picks: picks.map((p) => (p.gameId === "b1" ? { ...p, winningTeamId: "t:Texas" } : p)), score: 0 }).missing.bowls.length, 1);
});

import { sheetProgressLabel, submitBlocker } from "@/lib/pick-sheet";
test("progress and submit blocker wording", () => {
  const tb = { problem: false, blank: false, failed: false, saving: false };
  const c = sheetCompleteness({ bracket, games, picks: [], score: null });
  assert.equal(sheetProgressLabel(c), "0 of 12 picks, tiebreaker missing");
  assert.equal(submitBlocker(c, { saving: false, tiebreaker: tb }), "Still to do: 1 bowl game, 11 playoff games, the tiebreaker.");
  assert.equal(submitBlocker(null, { saving: false, tiebreaker: tb }), "Loading your sheet.");
});

test("a cleared tiebreaker box or an unsaved one blocks Submit even when the server has a score", () => {
  const done = { complete: true, picked: 12, total: 12, missing: { bowls: [], slots: [], tiebreaker: false } };
  const tb = { problem: false, blank: false, failed: false, saving: false };
  assert.equal(submitBlocker(done, { saving: false, tiebreaker: tb }), null);
  assert.equal(submitBlocker(done, { saving: false, tiebreaker: { ...tb, blank: true } }), "Still to do: the tiebreaker.");
  assert.match(submitBlocker(done, { saving: false, tiebreaker: { ...tb, failed: true } })!, /did not save/);
  assert.match(submitBlocker(done, { saving: false, tiebreaker: { ...tb, saving: true } })!, /Saving/);
});
