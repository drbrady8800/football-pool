import test from "node:test";
import assert from "node:assert/strict";
import { checkLocalDatabaseUrl } from "@/lib/local-database";

const ok = (url: string | undefined, env = {}) => checkLocalDatabaseUrl(url, env).ok;

test("local hosts pass", () => {
  for (const u of ["postgres://admin:password@localhost:5433/fp", "postgresql://a:b@127.0.0.1/db", "postgres://a:b@[::1]:5432/db"])
    assert.equal(ok(u), true, u);
});

test("anything not provably on this computer is refused", () => {
  for (const u of [undefined, "", "not a url", "postgres://a:b@ep-x.neon.tech/db", "postgres://a:b@localhost.neon.tech/db",
    "postgres://localhost:pw@ep-x.neon.tech/db", "postgres://a:b@localhost/db?host=ep-x.neon.tech",
    "postgres://a:b@localhost/db?hostaddr=10.0.0.1", "postgres:///db", "postgres://a:b@localhost,ep-x.neon.tech/db",
    "mysql://a:b@localhost/db"])
    assert.equal(ok(u), false, String(u));
});

test("a deployment or production run is refused even with a local URL", () => {
  const url = "postgres://a:b@localhost:5433/db";
  assert.equal(ok(url, { VERCEL: "1" }), false);
  assert.equal(ok(url, { NODE_ENV: "production" }), false);
});

test("the reason never contains the URL", () => {
  const r = checkLocalDatabaseUrl("postgres://user:s3cret@ep-x.neon.tech/db", {});
  assert.equal(r.ok, false);
  assert.doesNotMatch(r.ok ? "" : r.reason, /s3cret|neon/);
});
