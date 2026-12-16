import test from "node:test";
import assert from "node:assert/strict";
import { sortPlayers } from "@/lib/admin-sort";
import type { AdminPlayer } from "@/db/utils/pool-users";

const p = (id: string, name: string, linked: boolean, sheetStatus: AdminPlayer["sheetStatus"]): AdminPlayer =>
  ({ id, name, email: null, emailVerified: true, isAdmin: false, linked, lastSeason: 2026, sheetStatus });
const list = [p("1", "Cy", true, "submitted"), p("2", "amy", false, "none"), p("3", "Bo", true, "draft"), p("4", "Al", true, "none")];
const names = (rows: AdminPlayer[]) => rows.map((r) => r.name);

test("name: A to Z ignoring case, and reversed", () => {
  assert.deepEqual(names(sortPlayers(list, "name", "asc")), ["Al", "amy", "Bo", "Cy"]);
  assert.deepEqual(names(sortPlayers(list, "name", "desc")), ["Cy", "Bo", "amy", "Al"]);
});

test("picks: nothing saved first, then draft, then submitted; ties by name", () => {
  assert.deepEqual(names(sortPlayers(list, "picks", "asc")), ["Al", "amy", "Bo", "Cy"]);
  assert.deepEqual(names(sortPlayers(list, "picks", "desc")), ["Cy", "Bo", "Al", "amy"]);
});

test("signed up: not signed up first, ties by name; the input is not changed", () => {
  const before = names(list);
  assert.deepEqual(names(sortPlayers(list, "signedUp", "asc")), ["amy", "Al", "Bo", "Cy"]);
  assert.deepEqual(names(list), before);
});
