import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";

// A route "reads picks" when it, or an @/db/utils module it imports, touches the picks tables.
const READS = /schema\/(picks|scorePredictions)|query\.(picks|scorePredictions)/;
const HIDES = /loadPicksWindow|picksWindow\(|isLocked\(|hideUntilLock/;
const ALLOWED: Record<string, string> = {
  "standings/all": "points of finished games only",
  "scoreboard": "per-game pick counts, no names, each withheld until that game kicks off (db/utils/scoreboard.ts, lib/scoreboard.ts; if-it-ended-now only for live games)",
  "onboarding": "links a Clerk account to a player; reads only each player's latest season with picks (pool-users)",
  "me/easy-mode": "writes the caller's own text-size setting, returns no picks (pool-users imports the picks table for lastSeasons)",
  "admin/users": "admin list; reads only each player's latest season with picks (pool-users)",
  "admin/users/[userId]/unlink": "admin write, returns no picks",
  "admin/users/backfill-emails": "admin write: fills in missing emails and sends receipts; returns only counts (pool-users, pick-receipt)",
  "admin/users/[userId]/receipt": "emails a player their own submitted picks; returns only an outcome to the admin (db/utils/pick-receipt.ts)",
  "users": "who has picked, not what",
  "users/[userId]/history": "season totals",
  "admin/users/[userId]/merge": "admin, counts only"
};

function withImports(source: string): string {
  const mods = [...source.matchAll(/from\s+["']@\/db\/utils\/([\w-]+)["']/g)].map((m) => `db/utils/${m[1]}.ts`);
  return [source, ...mods.filter(existsSync).map((f) => readFileSync(f, "utf8"))].join("\n");
}

test("every route that reads picks hides other players' picks until lock", () => {
  for (const file of globSync("app/api/**/route.ts")) {
    const name = file.replaceAll("\\", "/").replace(/^app\/api\/|\/route\.ts$/g, "");
    const all = withImports(readFileSync(file, "utf8"));
    if (!READS.test(all) || name in ALLOWED) continue;
    assert.match(all, HIDES, `${name} reads picks without the lock check; use loadPicksWindow or add it to ALLOWED with a reason`);
  }
});

// Drafts must never be counted: a module that reads the picks tables must filter through the
// submissions rule (db/utils/submissions.ts) unless it is one of the reviewed writers below.
// Comments are stripped first, so a mention in a comment neither triggers nor satisfies the check.
const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const READS_PICK_TABLES = /schema\/(picks|scorePredictions)\b|query\.(picks|scorePredictions)|\bpicks\b[^\n]*\.from\(|\.from\((picks|scorePredictions)\)/;
const SUBMITTED_FILTER = /isSubmitted\(|pickSubmissions/;
const DRAFT_SAFE: Record<string, string> = {
  "db/utils/pick-sheet.ts": "the owner's own draft, loaded and saved",
  "db/utils/ingest-picks.ts": "admin CSV writer; creates submissions",
  "db/utils/score-season-picks.ts": "writes points on stored picks; every read filters",
  "db/utils/pool-users.ts": "admin status lists draft and submitted apart",
  "db/utils/submissions.ts": "the rule itself"
};

test("every module that reads picks or tiebreaker guesses filters out drafts", () => {
  const files = ["app/**/*.ts", "app/**/*.tsx", "components/**/*.tsx", "lib/server/*.ts", "db/utils/*.ts"].flatMap((g) => globSync(g));
  assert.ok(files.length > 50, "the scan should see the app");
  for (const file of files) {
    const name = file.replaceAll("\\", "/");
    const source = stripComments(readFileSync(file, "utf8"));
    if (!READS_PICK_TABLES.test(source) || name in DRAFT_SAFE) continue;
    assert.match(source, SUBMITTED_FILTER, `${name} reads picks without isSubmitted(); drafts would be counted`);
  }
});
