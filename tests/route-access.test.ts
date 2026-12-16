import test from "node:test";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";

type Guard = "withPublic" | "withSession" | "withUser" | "withAdmin" | "withAdminView";

// Every API method and who may call it (plan's Access table: results are
// public, writes are admin). A new route must be added here on purpose.
const EXPECTED: Record<string, Record<string, Guard>> = {
  "admin/sync-status": { GET: "withAdminView" },
  "admin/users": { GET: "withAdminView" },
  "admin/users/backfill-emails": { POST: "withAdmin" },
  "admin/users/[userId]/unlink": { POST: "withAdmin" },
  "admin/users/[userId]/receipt": { POST: "withAdmin" },
  "admin/users/[userId]/merge": { GET: "withAdmin", POST: "withAdmin" },
  "games": { GET: "withPublic", POST: "withAdmin", PUT: "withAdmin" },
  "bracket": { GET: "withPublic" },
  "games/[gameId]": { GET: "withPublic" },
  "me/easy-mode": { PUT: "withUser" },
  "onboarding": { POST: "withSession" },
  "scoreboard": { GET: "withPublic" },
  "picks": { GET: "withPublic", POST: "withAdmin" },
  "picks/me": { GET: "withUser", PUT: "withUser" },
  "picks/me/submit": { POST: "withUser" },
  "scoring": { GET: "withPublic" },
  "standings": { GET: "withPublic" },
  "standings/all": { GET: "withPublic" },
  "teams": { POST: "withAdmin", PUT: "withAdmin" },
  "users": { GET: "withPublic" },
  "users/[userId]": { GET: "withPublic" },
  "users/[userId]/history": { GET: "withPublic" }
};
const routes = globSync("app/api/**/route.{ts,tsx,js,jsx}").map((file) => ({
  name: file.replaceAll("\\", "/").replace(/^app\/api\/|\/route\.\w+$/g, ""),
  source: readFileSync(file, "utf8")
}));

test("every API handler has exactly the expected guard", () => {
  const actual = Object.fromEntries(routes.map(({ name, source }) => [name, Object.fromEntries(
    [...source.matchAll(/^export const ([A-Z]+) = (\w+)\(/gm)].map((m) => [m[1], m[2]]))]));
  assert.deepEqual(actual, EXPECTED);
});

test("no handler is exported in a form the table cannot see", () => {
  for (const { name, source } of routes) {
    const stray = source.match(
      /^export (?!const (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) = with(Public|Session|User|AdminView|Admin)\(|const dynamic = ).*/gm);
    assert.equal(stray, null, `${name}: ${stray}`);
  }
});

test("no route returns whole user rows", () => {
  for (const { name, source } of routes) {
    assert.doesNotMatch(source, /\buser: true|query\.users\.find\w+\((?!\s*\{\s*columns)/, name);
    if (name !== "standings/all") assert.doesNotMatch(source, /from\(users\)/, name); // selects id and name only
  }
});
