import test from "node:test";
import assert from "node:assert/strict";
import { parseSeasonParam } from "@/lib/server/season-param";

test("parseSeasonParam: empty means the current season", () => {
  for (const raw of [null, undefined, ""]) {
    assert.deepEqual(parseSeasonParam(raw, 2026, []), { ok: true, season: 2026 });
  }
});

test("parseSeasonParam: a valid year passes", () => {
  assert.deepEqual(parseSeasonParam("2025", 2026, []), { ok: true, season: 2025 });
});

test("parseSeasonParam: anything else is a 400 with one message", async () => {
  for (const raw of ["abc", "2025.5", " 2025", "1999", "2027"]) {
    const result = parseSeasonParam(raw, 2026, []);
    assert.equal(result.ok, false, raw);
    if (result.ok) continue;
    assert.equal(result.response.status, 400, raw);
    const body = (await result.response.json()) as { error: string };
    assert.equal(body.error, "Unknown season. Pick a season from the list.");
  }
});
