import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { errorMessage } from "@/lib/server/error-message";

const sql = 'select "id" from "users" where "users"."id" = $1';
const param = "not-a-uuid";
const pgMessage = "invalid input syntax for type uuid";

// drizzle-orm ships two builds whose DrizzleQueryErrors are different classes.
// tsx compiles the import above to require, so load both builds by file.
const load = createRequire(import.meta.url);
const errorsPath = load.resolve("drizzle-orm/errors").replace(/\.c?js$/, "");
const cjsModule = load(`${errorsPath}.cjs`) as typeof import("drizzle-orm/errors");
const esmModule = load(`${errorsPath}.js`) as typeof import("drizzle-orm/errors");

test("the two drizzle-orm builds have different classes", () => {
  assert.notEqual(cjsModule.DrizzleQueryError, esmModule.DrizzleQueryError);
});

for (const [name, QueryError] of [
  ["cjs", cjsModule.DrizzleQueryError],
  ["esm", esmModule.DrizzleQueryError]
] as const) {
  test(`DrizzleQueryError (${name}) returns only the cause's message`, () => {
    const error = new QueryError(sql, [param], new Error(pgMessage));
    assert.ok(error.message.includes(sql) && error.message.includes(param));

    const message = errorMessage(error);
    assert.equal(message, pgMessage);
    assert.ok(!message.includes(sql));
    assert.ok(!message.includes(param));
  });

  test(`DrizzleQueryError (${name}) with no Error cause returns 'Database error'`, () => {
    assert.equal(errorMessage(new QueryError(sql, [param])), "Database error");
    const stringCause = new QueryError(sql, [param], param as unknown as Error);
    assert.equal(errorMessage(stringCause), "Database error");
  });
}

test("nested DrizzleQueryErrors unwrap to the Postgres message", () => {
  const inner = new DrizzleQueryError(sql, [param], new Error(pgMessage));
  assert.equal(errorMessage(new DrizzleQueryError(sql, [param], inner)), pgMessage);
  const empty = new DrizzleQueryError(sql, [param], new DrizzleQueryError(sql, [param]));
  assert.equal(errorMessage(empty), "Database error");
});

test("a Postgres error's own cause is not unwrapped", () => {
  const pgError = new Error(pgMessage, { cause: new Error("socket closed") });
  assert.equal(errorMessage(new DrizzleQueryError(sql, [param], pgError)), pgMessage);
});

test("plain Error returns its message", () => {
  assert.equal(errorMessage(new Error("CSV must include a \"Score\" column")), "CSV must include a \"Score\" column");
});

test("a thrown string returns 'Unknown error'", () => {
  assert.equal(errorMessage("boom"), "Unknown error");
});
