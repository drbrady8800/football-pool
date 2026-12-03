import test from "node:test";
import assert from "node:assert/strict";
import { assignSlots, sliceTimeline, topPlayers } from "@/lib/trend-range";

const row = (gameId: string, gameDate: string, isCfp = false) => ({ gameId, gameDate, isCfp });
const rows = [
  row("a", "2025-12-20T01:00:00.000Z", true), row("b", "2025-12-27T00:59:59.999Z"),
  row("c", "2025-12-27T01:00:00.000Z"), row("d", "2026-01-01T17:00:00.000Z", true),
  row("e", "2026-01-03T01:00:00.000Z"), row("f", "2026-01-03T01:00:00.000Z")
];
const ids = (r: typeof rows) => r.map((x) => x.gameId).join("");
const cut = (range: Parameters<typeof sliceTimeline>[1], r = rows) => ids(sliceTimeline(r, range));

test("all keeps every row; cfp keeps CFP rows, tie breaker included", () => {
  assert.equal(cut({ preset: "all" }), "abcdef");
  assert.equal(cut({ preset: "cfp" }), "ad");
  const tie = [row("c", "2026-01-20T00:30:00.000Z", true), row("tiebreak", "2026-01-20T00:30:00.000Z", true)];
  assert.equal(cut({ preset: "cfp" }, tie), "ctiebreak");
});
test("last 7 days counts back from the last finished game, not from today, and includes both ends", () => {
  assert.equal(cut({ preset: "last7" }), "cdef");
  assert.equal(cut({ preset: "last7" }, rows.toReversed()), "fedc");
});
test("custom is inclusive, and a reversed pair is swapped", () => {
  assert.equal(cut({ preset: "custom", fromGameId: "b", toGameId: "d" }), "bcd");
  assert.equal(cut({ preset: "custom", fromGameId: "d", toGameId: "b" }), "bcd");
  assert.equal(cut({ preset: "custom", fromGameId: "c", toGameId: "c" }), "c");
});
test("custom ids from another season show everything; empty input stays empty", () => {
  assert.equal(cut({ preset: "custom", fromGameId: "zz", toGameId: "c" }), "abcdef");
  for (const preset of ["all", "cfp", "last7"] as const) assert.equal(cut({ preset }, []), "");
});
test("highlight slots: a player keeps their slot, a new one takes the first free; top players by points then id", () => {
  assert.deepEqual(assignSlots(["a", "b", "c"], ["a", "c", "d"]), ["a", "d", "c"]);
  assert.deepEqual(topPlayers([{ points: { z: 3, b: 5, a: 5 } }], 2), ["a", "b"]);
});
