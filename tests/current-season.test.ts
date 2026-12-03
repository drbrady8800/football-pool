import test from "node:test";
import assert from "node:assert/strict";
import { currentSeason, extraSeasons } from "@/lib/server/current-season";
import { getBowlYear } from "@/lib/utils";

const local = "postgres://u:p@localhost:5432/db";
const neon = "postgres://u:p@ep-1.neon.tech/db";

test("currentSeason honours POOL_CURRENT_SEASON only locally and only when valid", () => {
  assert.equal(currentSeason({ POSTGRES_URL: local, POOL_CURRENT_SEASON: "2099" }), 2099);
  assert.equal(currentSeason({ POSTGRES_URL: local, POOL_CURRENT_SEASON: "2098" }), 2098);
  assert.equal(currentSeason({ POSTGRES_URL: local, POOL_CURRENT_SEASON: "2025" }), 2025);
  for (const v of ["abc", "2097", undefined]) {
    assert.equal(currentSeason({ POSTGRES_URL: local, POOL_CURRENT_SEASON: v }), getBowlYear());
  }
  assert.equal(currentSeason({ POSTGRES_URL: neon, POOL_CURRENT_SEASON: "2099" }), getBowlYear());
});

test("extraSeasons lists the Test season only on a local database", () => {
  assert.deepEqual(extraSeasons({ POSTGRES_URL: local }), [2099, 2098]);
  assert.deepEqual(extraSeasons({ POSTGRES_URL: neon }), []);
  assert.deepEqual(extraSeasons({ POSTGRES_URL: local, VERCEL: "1" }), []);
});
