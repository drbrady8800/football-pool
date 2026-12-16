import test from "node:test";
import assert from "node:assert/strict";
import { exportLists } from "@/lib/admin-export";
import type { AdminPlayer } from "@/db/utils/pool-users";

const p = (o: Partial<AdminPlayer>): AdminPlayer =>
  ({ id: Math.random().toString(), name: "X", email: null, emailVerified: true, isAdmin: false, linked: true, lastSeason: 2026, sheetStatus: "none", ...o });

test("submitted vs not submitted: draft-only and nothing-saved both count as not submitted", () => {
  const out = exportLists([
    p({ name: "A", sheetStatus: "submitted" }),
    p({ name: "B", sheetStatus: "draft" }),
    p({ name: "C", sheetStatus: "none" })
  ], 2026);
  assert.deepEqual(out.submitted, ["A"]);
  assert.deepEqual(out.notSubmitted, ["B", "C"]);
});

test("names are trimmed, de-duplicated, sorted ignoring case; blanks skipped; no email needed", () => {
  const out = exportLists([
    p({ name: " zed ", sheetStatus: "submitted", email: null }),
    p({ name: "Zed", sheetStatus: "submitted" }),
    p({ name: "amy", sheetStatus: "submitted" }),
    p({ name: "  ", sheetStatus: "submitted" })
  ], 2026);
  assert.deepEqual(out.submitted, ["amy", "Zed"]);
});

test("not signed up: last 3 seasons only, linked players excluded", () => {
  const out = exportLists([
    p({ name: "Zoe", linked: false, lastSeason: 2026 }),
    p({ name: "Amy", linked: false, lastSeason: 2024 }),
    p({ name: "Old", linked: false, lastSeason: 2023 }),
    p({ name: "Never", linked: false, lastSeason: null }),
    p({ name: "Linked", linked: true, lastSeason: 2026 })
  ], 2026);
  assert.deepEqual(out.notSignedUp, ["Amy", "Zoe"]);
});
