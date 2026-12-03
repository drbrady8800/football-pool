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

test("error code is read from the body, even with a fixed message", async (t) => {
  reply(t, '{"error":"E","code":"taken"}', 409);
  await assert.rejects(apiFetch("/onboarding", { method: "POST", json: {}, errorMessage: "F", fixedMessage: true }),
    (e: unknown) => e instanceof ApiError && e.message === "F" && e.code === "taken");
});

// A stand-in browser: the global Clerk object and location.
function browser(t: any, getToken: () => Promise<string | null>, session = true) {
  const assigned: string[] = [];
  (globalThis as any).window = {
    Clerk: { loaded: true, session: session ? { getToken } : null },
    location: { href: "http://localhost:3000/games?year=2025", assign: (u: string) => assigned.push(u) }
  };
  t.after(() => delete (globalThis as any).window);
  return assigned;
}

test("a 401 with a fresh token repeats the request once, with the token", async (t) => {
  browser(t, async () => "tok");
  const responses = [new Response("{}", { status: 401 }), new Response('{"ok":true}')];
  const m = (t.mock.method(globalThis, "fetch", async () => responses.shift()!) as any).mock;
  assert.deepEqual(await apiFetch("/onboarding", { method: "POST", json: { name: "A" }, errorMessage: "no" }), { ok: true });
  assert.equal(m.calls.length, 2);
  assert.equal(new Headers(m.calls[1].arguments[1].headers).get("authorization"), "Bearer tok");
  assert.equal(m.calls[1].arguments[1].body, '{"name":"A"}');
});

test("a 401 twice is not repeated again", async (t) => {
  browser(t, async () => "tok");
  const m = reply(t, '{"error":"Sign in to continue","code":"signed_out"}', 401);
  await assert.rejects(apiFetch("/onboarding", { method: "POST", json: {}, errorMessage: "no" }),
    (e: unknown) => e instanceof ApiError && e.status === 401);
  assert.equal(m.calls.length, 2);
});

for (const [label, getToken, session] of [
  ["no token", async () => null, true],
  ["no session", async () => "tok", false]
] as const) {
  test(`a 401 with ${label} goes to sign-in and back`, async (t) => {
    const assigned = browser(t, getToken, session);
    const m = reply(t, '{"error":"Sign in to continue","code":"signed_out"}', 401);
    await assert.rejects(apiFetch("/onboarding", { method: "POST", json: {}, errorMessage: "no" }),
      (e: unknown) => e instanceof ApiError && e.code === "signed_out");
    assert.equal(m.calls.length, 1);
    assert.deepEqual(assigned, [`/sign-in?redirect_url=${encodeURIComponent(`/continue?to=${encodeURIComponent("/games?year=2025")}`)}`]);
  });
}

test("a 401 when Clerk fails surfaces the original error", async (t) => {
  const assigned = browser(t, async () => { throw new Error("offline"); });
  const m = reply(t, '{"error":"Sign in to continue","code":"signed_out"}', 401);
  await assert.rejects(apiFetch("/onboarding", { method: "POST", json: {}, errorMessage: "no" }),
    (e: unknown) => e instanceof ApiError && e.message === "Sign in to continue");
  assert.equal(m.calls.length, 1);
  assert.deepEqual(assigned, []);
});
