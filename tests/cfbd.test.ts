import test from "node:test";
import assert from "node:assert/strict";
import { fetchPostseasonGames } from "@/lib/server/cfbd";

test("missing key fails with the variable's name, without calling CFBD", async (t) => {
  delete process.env.CFBD_API_KEY;
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response("[]"));
  await assert.rejects(fetchPostseasonGames(2025), /CFBD_API_KEY is not set/);
  assert.equal(fetchMock.mock.callCount(), 0);
});
