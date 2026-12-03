import test from "node:test";
import assert from "node:assert/strict";
import { dayLabel, groupByDay, startDayIndex } from "@/lib/games-strip";

const TZ = "America/Chicago";
const g = (id: string, iso: string, isComplete = false) => ({ id, gameDate: iso, isComplete });

test("days are in the given time zone, games by time then id", () => {
  const groups = groupByDay([g("b", "2026-01-03T01:00:00Z"), g("a", "2026-01-03T01:00:00Z"), g("c", "2026-01-02T20:00:00Z")], TZ);
  assert.deepEqual(groups.map((x) => x.day), ["2026-01-02"]);
  assert.deepEqual(groups[0].games.map((x) => x.id), ["c", "a", "b"]);
});
test("start day: in progress, else today, else next, else last, else -1", () => {
  const groups = groupByDay([g("1", "2025-12-30T18:00:00Z", true), g("2", "2026-01-01T18:00:00Z"), g("3", "2026-01-05T18:00:00Z")], TZ);
  assert.equal(startDayIndex(groups, new Date("2025-12-31T20:00:00Z"), TZ), 1);
  assert.equal(startDayIndex(groups, new Date("2026-01-05T12:00:00Z"), TZ), 2);
  assert.equal(startDayIndex(groups, new Date("2026-01-03T12:00:00Z"), TZ), 2);
  assert.equal(startDayIndex(groups, new Date("2026-02-01T12:00:00Z"), TZ), 2);
  const live = groupByDay([g("1", "2025-12-30T18:00:00Z"), g("2", "2026-01-01T18:00:00Z")], TZ);
  assert.equal(startDayIndex(live, new Date("2025-12-30T20:00:00Z"), TZ), 0);
  assert.equal(startDayIndex([], new Date(), TZ), -1);
});
test("day labels", () => {
  const now = new Date("2025-12-26T18:00:00Z");
  assert.equal(dayLabel("2025-12-26", now, TZ), "Today");
  assert.equal(dayLabel("2025-12-27", now, TZ), "Tomorrow");
  assert.equal(dayLabel("2025-12-25", now, TZ), "Yesterday");
  assert.equal(dayLabel("2025-12-27", new Date("2025-12-20T18:00:00Z"), TZ), "Sat, Dec 27");
});
