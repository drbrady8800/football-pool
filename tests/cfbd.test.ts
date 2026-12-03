import test from "node:test";
import assert from "node:assert/strict";
import { fetchPostseasonGames, fetchPostseasonGamesWithLimit } from "@/lib/server/cfbd";

test("missing key fails with the variable's name, without calling CFBD", async (t) => {
  delete process.env.CFBD_API_KEY;
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response("[]"));
  await assert.rejects(fetchPostseasonGames(2025), /CFBD_API_KEY is not set/);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("failed request names the path and HTTP status", async (t) => {
  process.env.CFBD_API_KEY = "test-key";
  t.after(() => delete process.env.CFBD_API_KEY);
  t.mock.method(globalThis, "fetch", async () => new Response("", { status: 401 }));
  await assert.rejects(fetchPostseasonGames(2025), { message: "CFBD request failed (/games): 401" });
  t.mock.method(globalThis, "fetch", async () => new Response("", { status: 401, statusText: "Unauthorized" }));
  await assert.rejects(fetchPostseasonGames(2025), { message: "CFBD request failed (/games): 401 Unauthorized" });
});

test("call limit header is read as a non-negative integer, else null", async (t) => {
  process.env.CFBD_API_KEY = "test-key";
  t.after(() => delete process.env.CFBD_API_KEY);
  const respond = (headers: Record<string, string>) =>
    t.mock.method(globalThis, "fetch", async () => new Response("[]", { headers }));
  respond({ "X-CallLimit-Remaining": "812" });
  assert.deepEqual(await fetchPostseasonGamesWithLimit(2025), { games: [], callsRemaining: 812 });
  respond({});
  assert.equal((await fetchPostseasonGamesWithLimit(2025)).callsRemaining, null);
  respond({ "X-CallLimit-Remaining": "abc" });
  assert.equal((await fetchPostseasonGamesWithLimit(2025)).callsRemaining, null);
  assert.deepEqual(await fetchPostseasonGames(2025), []);
});

test("a timeout and a network failure get plain messages with an 8 second limit", async (t) => {
  process.env.CFBD_API_KEY = "test-key";
  t.after(() => delete process.env.CFBD_API_KEY);
  const timeout = t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort(new DOMException("x", "TimeoutError")));
  t.mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => {
    throw init?.signal?.reason;
  });
  await assert.rejects(fetchPostseasonGames(2025), { message: "CFBD request failed (/games): timed out" });
  assert.equal(timeout.mock.calls[0].arguments[0], 8000);
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("fetch failed");
  });
  await assert.rejects(fetchPostseasonGames(2025), { message: "CFBD request failed (/games): network error" });
});
