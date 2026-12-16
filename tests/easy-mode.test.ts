import test from "node:test";
import assert from "node:assert/strict";

import type { Viewer } from "../lib/access";
import { easyCookie, parseEasyCookie, parseEasyModeBody, resolveEasyMode } from "../lib/easy-mode";

const player = (easyMode: boolean): Viewer => ({
  state: "player",
  user: { id: "u", name: "A", email: null, emailVerified: false, isAdmin: false, clerkUserId: "c", easyMode }
});

test("cookie: only exactly 1 is on", () => {
  assert.deepEqual(
    ["1", "0", "", "yes", "true", " 1", "1".repeat(4096), undefined].map(parseEasyCookie),
    [true, false, false, false, false, false, false, false]
  );
  assert.equal(easyCookie(true), "fp_easy=1; Path=/; Max-Age=31536000; SameSite=Lax");
  assert.match(easyCookie(false), /^fp_easy=0;/);
});

test("a player's account wins over the cookie; everyone else uses the cookie", () => {
  assert.equal(resolveEasyMode(player(true), undefined), true);
  assert.equal(resolveEasyMode(player(false), "1"), false);
  assert.equal(resolveEasyMode({ state: "signed_out" }, "1"), true);
  assert.equal(resolveEasyMode({ state: "unlinked", clerkUserId: "c" }, "0"), false);
});

test("request body", () => {
  assert.deepEqual(
    [{ on: true }, { on: false }, { on: "true" }, {}, null, [], { on: true, extra: 1 }].map(parseEasyModeBody),
    [true, false, null, null, null, null, null]
  );
});
