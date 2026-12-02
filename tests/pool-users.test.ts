import test from "node:test";
import assert from "node:assert/strict";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { uniqueViolationResult, unmatchedClaimResult } from "@/db/utils/pool-users";

function pgError(code: string, constraint?: string) {
  return Object.assign(new Error("duplicate key value violates unique constraint"), { code, constraint });
}

const wrap = (cause: Error) => new DrizzleQueryError("update \"users\" set ...", ["x"], cause);

test("a clerk_user_id unique violation means already_linked", () => {
  assert.equal(uniqueViolationResult(wrap(pgError("23505", "users_clerk_user_id_unique"))), "already_linked");
});

test("an email unique violation means email_taken", () => {
  assert.equal(uniqueViolationResult(wrap(pgError("23505", "users_email_unique"))), "email_taken");
});

test("an unwrapped pg error is mapped too", () => {
  assert.equal(uniqueViolationResult(pgError("23505", "users_email_unique")), "email_taken");
});

test("a name index unique violation means name_taken", () => {
  assert.equal(uniqueViolationResult(wrap(pgError("23505", "users_name_lower_uidx"))), "name_taken");
  assert.equal(uniqueViolationResult(wrap(pgError("23505", "picks_user_game_uidx"))), null);
});

test("other unique constraints and other errors are not mapped", () => {
  assert.equal(uniqueViolationResult(wrap(pgError("23505", "users_pkey"))), null);
  assert.equal(uniqueViolationResult(wrap(pgError("22P02"))), null);
  assert.equal(uniqueViolationResult(new Error("boom")), null);
  assert.equal(uniqueViolationResult("boom"), null);
  assert.equal(uniqueViolationResult(null), null);
});

test("an unmatched claim is already_linked for the owner and taken for anyone else", () => {
  assert.equal(unmatchedClaimResult("ck1", "ck1"), "already_linked");
  assert.equal(unmatchedClaimResult("ck2", "ck1"), "taken");
  assert.equal(unmatchedClaimResult(null, "ck1"), "taken");
  assert.equal(unmatchedClaimResult(undefined, "ck1"), "taken");
});
