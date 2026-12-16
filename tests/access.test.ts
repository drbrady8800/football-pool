import test from "node:test";
import assert from "node:assert/strict";
import * as a from "@/lib/access";

const p = (id: string, name: string, clerkUserId: string | null = null, lastSeason: number | null = 2025): a.PlayerRow =>
  ({ id, name, clerkUserId, lastSeason });
const players = [p("1", "Zed"), p("2", "Curtis", null, 2024), p("3", "Curtis "), p("4", "Amy", "ck9"), p("5", "bob")];
const claim = (request: a.ClaimRequest, o: Partial<Parameters<typeof a.decideClaim>[0]> = {}) =>
  a.decideClaim({ clerkUserId: "ck1", request, players, email: { address: "me@x.com", verified: true }, adminEmails: undefined, ...o });
const primary = (address: string, verified: boolean) =>
  ({ primaryId: "e1", emails: [{ id: "e0", address: "other@x.com", verified: true }, { id: "e1", address, verified }] });

test("claimable: unclaimed only, trimmed, alphabetical in any case; same-named rows both appear", () => {
  assert.deepEqual(a.claimablePlayers(players).map((x) => [x.id, x.name]),
    [["5", "bob"], ["2", "Curtis"], ["3", "Curtis"], ["1", "Zed"]]);
  assert.deepEqual(Object.keys(a.claimablePlayers(players)[0]).sort(), ["id", "lastSeason", "name"]);
});

test("email: the primary one, only when verified", () => {
  assert.equal(a.verifiedPrimaryEmail(primary(" Me@X.com ", true)), "me@x.com");
  assert.equal(a.verifiedPrimaryEmail(primary("me@x.com", false)), null);
  assert.equal(a.verifiedPrimaryEmail({ ...primary("me@x.com", true), primaryId: null }), null);
});

test("primary email: kept even when unverified, with its flag", () => {
  assert.deepEqual(a.primaryEmail(primary(" Me@X.com ", true)), { address: "me@x.com", verified: true });
  assert.deepEqual(a.primaryEmail(primary("me@x.com", false)), { address: "me@x.com", verified: false });
  assert.equal(a.primaryEmail({ ...primary("me@x.com", true), primaryId: null }), null);
  assert.equal(a.primaryEmail(primary("  ", true)), null);
});

test("admin list: exact addresses, any case, spaces and empty entries ignored", () => {
  const list = " Boss@X.com , ,second@x.com,";
  for (const e of ["boss@x.com", "second@x.com"]) assert.ok(a.isAdminEmail(e, list));
  for (const e of ["notboss@x.com", "boss@x.co", "", null]) assert.ok(!a.isAdminEmail(e, list));
  for (const l of [undefined, "", ","]) assert.ok(!a.isAdminEmail("boss@x.com", l) && !a.isAdminEmail("", l) && !a.isAdminEmail(null, l));
});

test("an unverified address in ADMIN_EMAILS is stored but never makes an admin", () => {
  const d = claim({ playerId: "1" }, { email: a.primaryEmail(primary("boss@x.com", false)), adminEmails: "boss@x.com" });
  assert.deepEqual(d, { kind: "claim", playerId: "1", email: "boss@x.com", emailVerified: false, isAdmin: false });
  const c = claim({ name: "New" }, { email: a.primaryEmail(primary("boss@x.com", false)), adminEmails: "boss@x.com" });
  assert.deepEqual(c, { kind: "create", name: "New", email: "boss@x.com", emailVerified: false, isAdmin: false });
});

test("a stored address counts toward admin only when it was verified", () => {
  assert.ok(a.isVerifiedAdmin({ email: "boss@x.com", emailVerified: true }, "boss@x.com"));
  assert.ok(!a.isVerifiedAdmin({ email: "boss@x.com", emailVerified: false }, "boss@x.com"));
  assert.ok(!a.isVerifiedAdmin({ email: null, emailVerified: true }, "boss@x.com"));
});

test("an account with no email still claims a player, with no address", () => {
  assert.deepEqual(claim({ playerId: "1" }, { email: null }), { kind: "claim", playerId: "1", email: null, emailVerified: false, isAdmin: false });
});

test("claiming an unclaimed player; admin only from the list", () => {
  assert.deepEqual(claim({ playerId: "1" }), { kind: "claim", playerId: "1", email: "me@x.com", emailVerified: true, isAdmin: false });
  assert.deepEqual(claim({ playerId: "1" }, { adminEmails: "me@x.com" }), { kind: "claim", playerId: "1", email: "me@x.com", emailVerified: true, isAdmin: true });
});

test("a claimed or missing player is refused", () => {
  assert.deepEqual(claim({ playerId: "4" }), { kind: "reject", code: "taken" });
  assert.deepEqual(claim({ playerId: "nope" }), { kind: "reject", code: "unknown_player" });
});

test("an account that already has a player keeps it, whatever it asks for", () => {
  for (const request of [{ playerId: "1" }, { playerId: "4" }, { name: "New" }])
    assert.deepEqual(claim(request, { clerkUserId: "ck9" }), { kind: "already_linked", playerId: "4" });
});

test("new names: trimmed, not empty, unique in any case against claimed and unclaimed players", () => {
  assert.deepEqual(claim({ name: "  New Guy " }), { kind: "create", name: "New Guy", email: "me@x.com", emailVerified: true, isAdmin: false });
  for (const name of ["", "   "]) assert.deepEqual(claim({ name }), { kind: "reject", code: "name_empty" });
  for (const name of ["zed", " ZED ", "curtis", "AMY", "Bob"]) assert.deepEqual(claim({ name }), { kind: "reject", code: "name_taken" });
});

test("request body: exactly one of playerId or name, as a string", () => {
  assert.deepEqual(a.parseClaimRequest({ playerId: "1" }), { playerId: "1" });
  assert.deepEqual(a.parseClaimRequest({ name: "" }), { name: "" });
  for (const bad of [null, "x", [], {}, { playerId: 1 }, { name: null }, { playerId: "1", name: "x" }])
    assert.equal(a.parseClaimRequest(bad), null);
});

test("access: 401 signed out, 403 without a player, admin only from the pool user", () => {
  const user: a.PoolUser = { id: "1", name: "Zed", email: null, emailVerified: false, isAdmin: false, clerkUserId: "ck1", easyMode: false };
  const got = (w: a.Viewer, n: "player" | "admin") => {
    const d = a.decideAccess(w, n);
    return d.ok ? "ok" : `${d.status} ${d.code}`;
  };
  for (const n of ["player", "admin"] as const) {
    assert.equal(got({ state: "signed_out" }, n), "401 signed_out");
    assert.equal(got({ state: "unlinked", clerkUserId: "ck1" }, n), "403 no_player");
    assert.equal(got({ state: "player", user: { ...user, isAdmin: true } }, n), "ok");
  }
  assert.deepEqual([got({ state: "player", user }, "player"), got({ state: "player", user }, "admin")], ["ok", "403 not_admin"]);
});

test("admin list: the address being checked is matched in any case too", () => {
  assert.ok(a.isAdminEmail(" BOSS@x.com ", "boss@x.com"));
});

test("safeReturnPath keeps same-site paths exactly", () => {
  assert.equal(a.safeReturnPath("/games?year=2025"), "/games?year=2025");
  assert.equal(a.safeReturnPath("/leaderboard?year=2024"), "/leaderboard?year=2024");
  assert.equal(a.safeReturnPath("/games/7#top"), "/games/7#top");
  assert.equal(a.safeReturnPath("/%2F%2Fevil.com/../x"), "/x");
});

test("safeReturnPath sends everything else home", () => {
  for (const bad of [null, undefined, "", "leaderboard", "//evil.com", "/\\evil.com", "/\\\\evil.com", "/\tevil.com",
    "https://evil.com", "javascript:alert(1)", "/.//evil.com", "/a/..//evil.com", "/%2e//evil.com", "/%2E%2E//evil.com",
    "/%5C%5Cevil.com", "/%2F%2Fevil.com", "/welcome", "/welcome?from=/x", "/sign-in/factor-one", "/./welcome"]) {
    const result = a.safeReturnPath(bad);
    assert.ok(result === "/" || (result.startsWith("/") && !result.startsWith("//") && !result.includes("\\")), String(bad));
    if (bad !== "/%5C%5Cevil.com" && bad !== "/%2F%2Fevil.com") assert.equal(result, "/", String(bad));
  }
  // Encoded slashes stay encoded: a harmless same-site path, never an off-site URL.
  assert.equal(a.safeReturnPath("/%5C%5Cevil.com"), "/%5C%5Cevil.com");
  assert.equal(a.safeReturnPath("/%2F%2Fevil.com"), "/%2F%2Fevil.com");
});

const open = { season: 2026, state: "open", locksAt: "2026-12-19T23:00:00.000Z" } as const;
test("no picks in an open season: the picks page wins over the return path", () => {
  assert.equal(a.nextAfterSignIn({ to: "/games?year=2024", window: open, hasPicks: false }), "/picks?year=2026");
});
test("otherwise back where they were", () => {
  assert.equal(a.nextAfterSignIn({ to: "/games?year=2024", window: open, hasPicks: true }), "/games?year=2024");
  assert.equal(a.nextAfterSignIn({ to: "/games", window: { ...open, state: "locked" }, hasPicks: false }), "/games");
  assert.equal(a.nextAfterSignIn({ to: "/games", window: { season: 2026, state: "none", locksAt: null }, hasPicks: false }), "/games");
  assert.equal(a.nextAfterSignIn({ to: null, window: null, hasPicks: false }), "/");
});
test("never a loop, never off-site", () => {
  for (const to of ["/continue", "/continue?to=%2Fcontinue", "//evil.com", "https://evil.com/x"])
    assert.equal(a.nextAfterSignIn({ to, window: null, hasPicks: true }), "/", to);
  assert.equal(a.safeReturnPath("/continue?to=/games"), "/");
});
test("sign-in returns through /continue and keeps the year", () => {
  assert.equal(a.signInHref("/games?year=2024"), `/sign-in?redirect_url=${encodeURIComponent(`/continue?to=${encodeURIComponent("/games?year=2024")}`)}`);
  assert.equal(a.signInHref("/"), "/sign-in?redirect_url=%2Fcontinue");
  assert.equal(a.signInHref("//evil.example"), "/sign-in?redirect_url=%2Fcontinue");
  assert.equal(a.signInHref("/welcome"), "/sign-in?redirect_url=%2Fcontinue");
});
