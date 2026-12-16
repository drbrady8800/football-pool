import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import type { PoolUser, Viewer } from "@/lib/access";
import { AccessError, createGuards } from "@/lib/server/guards";

const player: PoolUser = { id: "u1", name: "Pat", email: "pat@x.com", emailVerified: true, isAdmin: false, clerkUserId: "ck1", easyMode: false };
const admin: PoolUser = { ...player, id: "u2", isAdmin: true, clerkUserId: "ck2" };
const viewers: Record<string, Viewer> = {
  signedOut: { state: "signed_out" },
  unlinked: { state: "unlinked", clerkUserId: "ck9" },
  player: { state: "player", user: player },
  admin: { state: "player", user: admin }
};

const request = () => new NextRequest("http://localhost/api/x");
const guardsFor = (viewer: Viewer | Error) => createGuards(async () => {
  if (viewer instanceof Error) throw viewer;
  return viewer;
});

// Runs a wrapped handler and records what it was given, if it ran at all.
async function call(level: "withPublic" | "withSession" | "withUser" | "withAdmin", viewer: Viewer | Error) {
  const guards = guardsFor(viewer);
  let ran: unknown = "not run";
  const handler = async (_request: NextRequest, _context: { n: number }, me?: unknown) => {
    ran = me;
    return Response.json({ ok: true });
  };
  const wrapped = level === "withPublic" ? guards.withPublic(handler) : guards[level](handler);
  const response = await wrapped(request(), { n: 1 });
  return { status: response.status, body: await response.json(), ran };
}

const errors = console.error;
test.beforeEach(() => { console.error = () => {}; });
test.afterEach(() => { console.error = errors; });

test("withPublic never checks the viewer", async () => {
  const r = await call("withPublic", new Error("clerk down"));
  assert.equal(r.status, 200);
  assert.equal(r.ran, undefined);
});

test("signed out: 401 signed_out on every guarded level, handler not run", async () => {
  for (const level of ["withSession", "withUser", "withAdmin"] as const) {
    const r = await call(level, viewers.signedOut);
    assert.equal(r.status, 401, level);
    assert.equal(r.body.code, "signed_out", level);
    assert.equal(r.ran, "not run", level);
  }
});

test("signed in without a player: session passes with the Clerk id; user and admin get 403 no_player", async () => {
  assert.deepEqual((await call("withSession", viewers.unlinked)).ran, { clerkUserId: "ck9" });
  for (const level of ["withUser", "withAdmin"] as const) {
    const r = await call(level, viewers.unlinked);
    assert.equal(r.status, 403, level);
    assert.equal(r.body.code, "no_player", level);
    assert.equal(r.ran, "not run", level);
  }
});

test("player: session and user pass, admin gets 403 not_admin", async () => {
  assert.deepEqual((await call("withSession", viewers.player)).ran, { clerkUserId: "ck1" });
  assert.deepEqual((await call("withUser", viewers.player)).ran, player);
  const r = await call("withAdmin", viewers.player);
  assert.equal(r.status, 403);
  assert.equal(r.body.code, "not_admin");
  assert.equal(r.ran, "not run");
});

test("admin passes every level and the handler gets the admin", async () => {
  for (const level of ["withSession", "withUser", "withAdmin"] as const) {
    assert.equal((await call(level, viewers.admin)).status, 200, level);
  }
  assert.deepEqual((await call("withAdmin", viewers.admin)).ran, admin);
});

test("a failing check is 503 auth_unavailable, never signed out", async () => {
  for (const level of ["withSession", "withUser", "withAdmin"] as const) {
    const r = await call(level, new Error("db down"));
    assert.equal(r.status, 503, level);
    assert.equal(r.body.code, "auth_unavailable", level);
    assert.equal(r.ran, "not run", level);
  }
});

test("a handler error is not turned into 503", async () => {
  const guards = guardsFor(viewers.admin);
  const wrapped = guards.withAdmin(async () => { throw new Error("handler bug"); });
  await assert.rejects(wrapped(request(), {}), /handler bug/);
});

test("requireUser and requireAdmin throw AccessError with status and code", async () => {
  await assert.rejects(guardsFor(viewers.signedOut).requireUser(),
    (e: unknown) => e instanceof AccessError && e.status === 401 && e.code === "signed_out");
  await assert.rejects(guardsFor(viewers.player).requireAdmin(),
    (e: unknown) => e instanceof AccessError && e.status === 403 && e.code === "not_admin");
  assert.deepEqual(await guardsFor(viewers.admin).requireAdmin(), admin);
});
