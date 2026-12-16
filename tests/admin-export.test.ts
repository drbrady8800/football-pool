import test from "node:test";
import assert from "node:assert/strict";
import { exportLists } from "@/lib/admin-export";
import type { AdminPlayer } from "@/db/utils/pool-users";

const p = (o: Partial<AdminPlayer>): AdminPlayer =>
  ({ id: Math.random().toString(), name: "X", email: null, emailVerified: true, isAdmin: false, linked: true, lastSeason: 2026, sheetStatus: "none", ...o });

test("submitted vs not submitted: draft-only and nothing-saved both count as not submitted", () => {
  const out = exportLists([
    p({ name: "A", email: "a@x.com", sheetStatus: "submitted" }),
    p({ name: "B", email: "b@x.com", sheetStatus: "draft" }),
    p({ name: "C", email: "c@x.com", sheetStatus: "none" })
  ], 2026);
  assert.deepEqual(out.submitted, ["a@x.com"]);
  assert.deepEqual(out.notSubmitted, ["b@x.com", "c@x.com"]);
});

test("emails are lowercased, trimmed, de-duplicated and sorted; blanks skipped", () => {
  const out = exportLists([
    p({ email: " Zed@X.com ", sheetStatus: "submitted" }),
    p({ email: "zed@x.com", sheetStatus: "submitted" }),
    p({ email: "amy@x.com", sheetStatus: "submitted" }),
    p({ email: "  ", sheetStatus: "submitted" })
  ], 2026);
  assert.deepEqual(out.submitted, ["amy@x.com", "zed@x.com"]);
});

test("signed-up players with no email are counted, not listed", () => {
  const out = exportLists([p({ email: null, sheetStatus: "none" }), p({ email: null, sheetStatus: "submitted" })], 2026);
  assert.deepEqual([out.submitted, out.notSubmitted, out.noEmail], [[], [], 2]);
});

test("not signed up: names only, last 3 seasons, sorted ignoring case, trimmed", () => {
  const out = exportLists([
    p({ name: " zoe ", linked: false, lastSeason: 2026 }),
    p({ name: "Amy", linked: false, lastSeason: 2024 }),
    p({ name: "Old", linked: false, lastSeason: 2023 }),
    p({ name: "Never", linked: false, lastSeason: null }),
    p({ name: "Linked", linked: true, lastSeason: 2026 })
  ], 2026);
  assert.deepEqual(out.notSignedUp, ["Amy", "zoe"]);
});
