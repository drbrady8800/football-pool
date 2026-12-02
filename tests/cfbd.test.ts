import test from "node:test";
import assert from "node:assert/strict";
import { fetchPostseasonGames } from "@/lib/server/cfbd";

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
