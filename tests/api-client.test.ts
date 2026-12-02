import test from "node:test";
import assert from "node:assert/strict";
import { apiFetch, ApiError } from "@/lib/api/client";

const reply = (t: any, body: string, status = 200) =>
  t.mock.method(globalThis, "fetch", async () => new Response(body, { status })).mock;

test("builds the query, skipping empty values, and returns JSON", async (t) => {
  const m = reply(t, '{"games":[]}');
  assert.deepEqual(await apiFetch("/games", { query: { year: 2025, x: undefined, y: null }, errorMessage: "no" }), { games: [] });
  assert.match(String(m.calls[0].arguments[0]), /\/api\/games\?year=2025$/);
});

test("json sets the content type; FormData does not", async (t) => {
  const m = reply(t, "{}");
  await apiFetch("/standings", { method: "POST", json: { a: 1 }, errorMessage: "no" });
  await apiFetch("/picks", { method: "POST", body: new FormData(), errorMessage: "no" });
  assert.equal(new Headers(m.calls[0].arguments[1].headers).get("content-type"), "application/json");
  assert.equal(new Headers(m.calls[1].arguments[1].headers).get("content-type"), null);
});

for (const [label, body, expected] of [
  ["details first", '{"error":"E","details":"D"}', "D"],
  ["then error", '{"error":"E"}', "E"],
  ["fallback for HTML", "<html>504</html>", "Failed to load games"],
  ["fallback for JSON null", "null", "Failed to load games"]
]) {
  test(`error message: ${label}`, async (t) => {
    reply(t, body, 504);
    await assert.rejects(apiFetch("/games", { errorMessage: "Failed to load games" }),
      (e: unknown) => e instanceof ApiError && e.status === 504 && e.message === expected);
  });
}
