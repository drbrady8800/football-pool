import test from "node:test";
import assert from "node:assert/strict";
import * as a from "@/lib/access";

const user = (o: Partial<a.PoolUser> = {}): a.PoolUser =>
  ({ id: "u1", name: "Paul", email: "paul@x.com", emailVerified: true, isAdmin: false, clerkUserId: "ck1", easyMode: false, ...o });
const player = (o: Partial<a.PoolUser> = {}): a.Viewer => ({ state: "player", user: user(o) });

test("viewer email: case-insensitive match, blanks ignored, empty list matches nothing", () => {
  assert.equal(a.isViewerEmail("Paul@X.com", " paul@x.com , other@x.com"), true);
  assert.equal(a.isViewerEmail("paul@x.com", ",, "), false);
  assert.equal(a.isViewerEmail("paul@x.com", undefined), false);
  assert.equal(a.isViewerEmail(null, "paul@x.com"), false);
});

test("an unverified address never grants viewing", () => {
  assert.equal(a.isVerifiedViewer({ email: "paul@x.com", emailVerified: false }, "paul@x.com"), false);
  assert.equal(a.isVerifiedViewer({ email: "paul@x.com", emailVerified: true }, "paul@x.com"), true);
});

test("admin_view: admins and viewers pass; plain players and visitors do not", () => {
  assert.equal(a.decideAccess(player({ isAdmin: true }), "admin_view").ok, true);
  assert.equal(a.decideAccess(player({ isViewer: true }), "admin_view").ok, true);
  const plain = a.decideAccess(player(), "admin_view");
  assert.equal(plain.ok === false && plain.status, 403);
  const out = a.decideAccess({ state: "signed_out" }, "admin_view");
  assert.equal(out.ok === false && out.status, 401);
});

test("a viewer is refused anything that needs admin", () => {
  const d = a.decideAccess(player({ isViewer: true }), "admin");
  assert.equal(d.ok === false && d.code, "not_admin");
  assert.equal(a.decideAccess(player({ isAdmin: true, isViewer: true }), "admin").ok, true);
});
