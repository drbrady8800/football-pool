import test from "node:test";
import assert from "node:assert/strict";
import { keptSheetSide } from "@/lib/merge-decision";
import { mergeErrorCode, sameSummary, summarizeMerge } from "@/db/utils/merge-players";

test("mergeErrorCode reads the RAISE text through Drizzle's cause chain", () => {
  const wrap = (m: string) => new Error("Failed query", { cause: new Error(m) });
  assert.deepEqual(["same_player", "not_found", "both_linked"].map((c) => mergeErrorCode(wrap(c))), ["same_player", "not_found", "both_linked"]);
  assert.equal(mergeErrorCode(new Error("not_found")), "not_found");
  assert.equal(mergeErrorCode(wrap("deadlock detected")), null);
  assert.equal(mergeErrorCode("not_found"), null);
});

test("summarizeMerge counts per season, newest first, and notes the account move", () => {
  const summary = summarizeMerge("a", "b", {
    from: { clerk_user_id: "user_1", email: "x@y.z" },
    movedPicks: [{ id: "1", season: 2026 }, { id: "2", season: 2026 }, { id: "3", season: 2025 }],
    droppedPicks: [{ id: "4", season: 2025 }],
    movedScores: [{ id: "s", season: 2026 }],
    droppedScores: [{ id: "t", season: 2025 }]
  });
  assert.deepEqual(summary, {
    from: "a",
    into: "b",
    accountMoves: true,
    email: "x@y.z",
    picksMoved: 3,
    picksDropped: 1,
    seasons: [
      { season: 2026, moved: 2, dropped: 0, score: "moved", submission: null },
      { season: 2025, moved: 1, dropped: 1, score: "dropped", submission: null }
    ]
  });
});

test("summarizeMerge for an unlinked source", () => {
  const s = summarizeMerge("a", "b", { from: { clerk_user_id: null, email: null }, movedPicks: [], droppedPicks: [], movedScores: [], droppedScores: [] });
  assert.equal(s.accountMoves, false);
  assert.equal(s.email, null);
  assert.deepEqual(s.seasons, []);
});

test("sameSummary: identical passes; any difference in email, season order or score fails", () => {
  const base = {
    accountMoves: true,
    email: "a@b.c",
    picksMoved: 3,
    picksDropped: 1,
    seasons: [
      { season: 2026, moved: 2, dropped: 0, score: "moved" as const, submission: null },
      { season: 2025, moved: 1, dropped: 1, score: null, submission: null }
    ]
  };
  assert.equal(sameSummary(base, structuredClone(base)), true);
  assert.equal(sameSummary(base, { ...base, email: "x@b.c" }), false);
  assert.equal(sameSummary(base, { ...base, seasons: [...base.seasons].reverse() }), false);
  assert.equal(sameSummary(base, { ...base, seasons: [{ ...base.seasons[0], score: "dropped" }, base.seasons[1]] }), false);
  assert.equal(sameSummary(base, { ...base, picksDropped: 2 }), false);
});

test("summarizeMerge records submissions moved and dropped", () => {
  const s = summarizeMerge("a", "b", {
    from: { clerk_user_id: null, email: null },
    movedPicks: [], droppedPicks: [{ id: "1", season: 2026 }], movedScores: [], droppedScores: [],
    movedSubmissions: [{ id: "u", season: 2025 }], droppedSubmissions: [{ id: "v", season: 2026 }]
  });
  assert.deepEqual(s.seasons.map((x) => [x.season, x.submission]), [[2026, "dropped"], [2025, "moved"]]);
});

test("keptSheetSide: one submitted side wins whole, site beats csv, ties keep the target", () => {
  assert.equal(keptSheetSide(null, null), null);
  assert.equal(keptSheetSide("csv", null), "from");
  assert.equal(keptSheetSide(null, "csv"), "into");
  assert.equal(keptSheetSide("site", "csv"), "from");
  assert.equal(keptSheetSide("csv", "site"), "into");
  assert.equal(keptSheetSide("site", "site"), "into");
  assert.equal(keptSheetSide("csv", "csv"), "into");
});
