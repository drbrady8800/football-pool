import test from "node:test";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { PgDialect } from "drizzle-orm/pg-core";

import * as a from "@/lib/access";
import * as s from "@/lib/scoring";
import { buildScoreboard } from "@/lib/scoreboard";
import { labelPlayer } from "@/lib/players";
import picks from "@/db/schema/picks";
import users from "@/db/schema/users";
import { visibleUserId, visibleUsers } from "@/db/utils/visibility";

const user = (o: Partial<a.PoolUser> = {}): a.PoolUser =>
  ({ id: "u1", name: "Paul", email: "paul@x.com", emailVerified: true, isAdmin: false, clerkUserId: "ck1", easyMode: false, ...o });
const player = (o: Partial<a.PoolUser> = {}): a.Viewer => ({ state: "player", user: user(o) });

// --- HIDDEN_PLAYER_VIEWERS: the same rule as VIEWER_EMAILS ---

test("hidden-viewer list: case-insensitive, trimmed, blanks ignored, empty list matches nobody", () => {
  const list = " Paul@X.com , ,other@x.com,";
  assert.equal(a.isVerifiedHiddenPlayerViewer({ email: "paul@x.com", emailVerified: true }, list), true);
  assert.equal(a.isVerifiedHiddenPlayerViewer({ email: "PAUL@x.COM", emailVerified: true }, list), true);
  assert.equal(a.isVerifiedHiddenPlayerViewer({ email: "other@x.com", emailVerified: true }, list), true);
  assert.equal(a.isVerifiedHiddenPlayerViewer({ email: "paul@x.co", emailVerified: true }, list), false);
  for (const l of [undefined, "", " , "]) assert.equal(a.isVerifiedHiddenPlayerViewer({ email: "paul@x.com", emailVerified: true }, l), false);
  assert.equal(a.isVerifiedHiddenPlayerViewer({ email: null, emailVerified: true }, list), false);
});

test("an unverified stored address never grants access to hidden players", () => {
  assert.equal(a.isVerifiedHiddenPlayerViewer({ email: "paul@x.com", emailVerified: false }, "paul@x.com"), false);
});

test("canSeeHiddenPlayers: only a player flagged by the list; admin and viewer grant nothing", () => {
  assert.equal(a.canSeeHiddenPlayers({ state: "signed_out" }), false);
  assert.equal(a.canSeeHiddenPlayers({ state: "unlinked", clerkUserId: "ck" }), false);
  assert.equal(a.canSeeHiddenPlayers(player()), false);
  assert.equal(a.canSeeHiddenPlayers(player({ isAdmin: true })), false);
  assert.equal(a.canSeeHiddenPlayers(player({ isViewer: true })), false);
  assert.equal(a.canSeeHiddenPlayers(player({ canSeeHidden: false, isAdmin: true })), false);
  assert.equal(a.canSeeHiddenPlayers(player({ canSeeHidden: true })), true);
});

// --- the visibility filter ---

test("visiblePlayers drops hidden rows unless the viewer may see them", () => {
  const rows = [{ id: "1", isHidden: false }, { id: "2", isHidden: true }, { id: "3" }];
  assert.deepEqual(a.visiblePlayers(rows, false).map((r) => r.id), ["1", "3"]);
  assert.deepEqual(a.visiblePlayers(rows, true).map((r) => r.id), ["1", "2", "3"]);
});

test("a hidden player is never claimable and looks like one that does not exist", () => {
  const players: a.PlayerRow[] = [
    { id: "1", name: "Amy", clerkUserId: null, lastSeason: 2025 },
    { id: "2", name: "Claude", clerkUserId: null, lastSeason: 2025, isHidden: true }
  ];
  assert.deepEqual(a.claimablePlayers(players).map((p) => p.id), ["1"]);
  const claim = (request: a.ClaimRequest) =>
    a.decideClaim({ clerkUserId: "ck1", request, players, email: null, adminEmails: undefined });
  assert.deepEqual(claim({ playerId: "2" }), { kind: "reject", code: "unknown_player" });
  assert.deepEqual(claim({ playerId: "999" }), { kind: "reject", code: "unknown_player" });
  assert.equal(claim({ playerId: "1" }).kind, "claim");
  // names are unique in the database, so a hidden name still counts as taken
  assert.deepEqual(claim({ name: "claude " }), { kind: "reject", code: "name_taken" });
});

test("labelPlayer marks hidden players in plain-text places", () => {
  assert.equal(labelPlayer("Claude", true), "Claude (hidden)");
  assert.equal(labelPlayer("Amy", false), "Amy");
  assert.equal(labelPlayer("Amy"), "Amy");
});

test("query conditions: none for allowed viewers; a hidden-player exclusion for everyone else", () => {
  assert.equal(visibleUsers(true), undefined);
  assert.equal(visibleUserId(picks.userId, true), undefined);
  const dialect = new PgDialect();
  const onUsers = dialect.sqlToQuery(visibleUsers(false)!);
  assert.match(onUsers.sql, /"users"\."is_hidden" = \$1/);
  assert.deepEqual(onUsers.params, [false]);
  const onPicks = dialect.sqlToQuery(visibleUserId(picks.userId, false)!);
  assert.match(onPicks.sql, /not exists \(select 1 from "users" where \("users"\."id" = "picks"\."user_id" and "users"\."is_hidden" = \$1\)\)/);
  assert.deepEqual(onPicks.params, [true]);
  assert.ok(users.isHidden);
});

// --- the tiebreak baseline: hidden players never change a visible player's points ---

const preds = (rows: [string, number][]) => rows.map(([userId, score]) => ({ userId, score }));
const HIDDEN = new Set(["ai"]);

test("tiebreak: visible players get the same points with or without a hidden guess", () => {
  const visible: [string, number][] = [["a", 52], ["b", 48], ["c", 55], ["d", 60], ["e", 61]];
  const without = s.getTiebreakResults(preds(visible), 50);
  // The hidden guess is closer than everyone (exact), equal to the closest, and far away.
  for (const guess of [50, 52, 49, 30, 90]) {
    const withHidden = s.getTiebreakResults(preds([...visible, ["ai", guess]]), 50, HIDDEN);
    for (const [id] of visible) assert.deepEqual(withHidden[id], without[id], `guess ${guess}, player ${id}`);
  }
});

test("tiebreak: the hidden player is scored against the visible baseline", () => {
  const visible: [string, number][] = [["a", 52], ["b", 48], ["c", 55]];
  const points = (guess: number) => s.getTiebreakResults(preds([...visible, ["ai", guess]]), 50, HIDDEN).ai.points;
  assert.equal(points(50), 4); // closer than the closest visible guess
  assert.equal(points(52), 4); // as close as the closest visible guess
  assert.equal(points(47), 3); // within 5, but further than the closest
  assert.equal(points(59), 2); // within 10
  assert.equal(points(80), 0);
  // without the hidden flag the old rule applies: an exact guess would have taken the 4 and the 2-offs would drop
  const plain = s.getTiebreakResults(preds([...visible, ["ai", 50]]), 50);
  assert.deepEqual(["a", "b"].map((k) => plain[k].points), [3, 3]);
});

test("tiebreak: with no visible guesses the hidden player is still the closest", () => {
  const r = s.getTiebreakResults(preds([["ai", 90]]), 50, HIDDEN);
  assert.equal(r.ai.points, 4);
});

// --- standings: hidden rows are flagged, visible numbers are unchanged ---

const game = (id: string, o: Partial<s.ScoringGame> = {}): s.ScoringGame => ({
  id, name: "Some Bowl", gameDate: `2025-12-${id.padStart(2, "0")}T18:00:00Z`, isComplete: true,
  homeTeamId: `h${id}`, awayTeamId: `a${id}`, winningTeamId: `h${id}`,
  homeTeamScore: 20, awayTeamScore: 10, cfpSlot: null, pointValue: 1, ...o
});
const pick = (userId: string, gameId: string, winningTeamId: string, pointsEarned: number | null = null) =>
  ({ userId, gameId, winningTeamId, pointsEarned });
const CHAMP = "College Football Playoff National Championship";

function pool(withHidden: boolean): s.SeasonScoringData {
  const base: s.SeasonScoringData = {
    users: [{ id: "u1", name: "Zed" }, { id: "u2", name: "Amy" }],
    games: [game("1"), game("2", { name: CHAMP, cfpSlot: 11, pointValue: 4 })],
    picks: [pick("u1", "1", "h1", 1), pick("u1", "2", "h2", 4), pick("u2", "1", "a1", 0), pick("u2", "2", "h2", 4)],
    scorePredictions: [{ userId: "u1", score: 34 }, { userId: "u2", score: 36 }]
  };
  if (!withHidden) return base;
  return {
    ...base,
    users: [...base.users, { id: "ai", name: "Claude", isHidden: true }],
    picks: [...base.picks, pick("ai", "1", "h1", 1), pick("ai", "2", "h2", 4)],
    scorePredictions: [...base.scorePredictions, { userId: "ai", score: 30 }] // exact: closer than both
  };
}

test("standings: every visible player's numbers are identical with and without the hidden player", () => {
  const without = s.computeStandings(pool(false));
  const withHidden = s.computeStandings(pool(true));
  const strip = (x: ReturnType<typeof s.computeStandings>) => x.filter((r) => r.userId !== "ai");
  assert.deepEqual(strip(withHidden), without);
  const ai = withHidden.find((r) => r.userId === "ai")!;
  assert.equal(ai.isHidden, true);
  assert.equal(ai.predictionPoints, 4);
  assert.equal(withHidden.filter((r) => r.isHidden).length, 1);
  assert.ok(without.every((r) => !("isHidden" in r)));
});

test("timeline: the tiebreak row gives visible players the same points with a hidden player present", () => {
  const rowOf = (data: s.SeasonScoringData, id: string) =>
    s.computeTimeline(data).find((r) => r.gameId === s.TIEBREAK_ROW_ID)!.points[id];
  for (const id of ["u1", "u2"]) assert.equal(rowOf(pool(true), id), rowOf(pool(false), id));
  assert.equal(rowOf(pool(true), "ai"), 1 + 4 + 4);
});

test("what-if standings (hypothetical totals) keep visible tiebreak points too", () => {
  const live = (data: s.SeasonScoringData) => ({ ...data, games: data.games.map((g) => (g.cfpSlot === 11 ? { ...g, isComplete: false, winningTeamId: null, homeTeamScore: null, awayTeamScore: null } : g)) });
  const opts = { hypothetical: { winners: { "2": "h2" }, totalScore: 35 } };
  const without = s.computeStandings(live(pool(false)), opts);
  const withHidden = s.computeStandings(live(pool(true)), opts).filter((r) => r.userId !== "ai");
  assert.deepEqual(withHidden, without);
});

test("the scoreboard's 'if games ended now' carries the hidden flag only for hidden rows", () => {
  const data = pool(true);
  const live = { ...data.games[1], isComplete: false, winningTeamId: null, homeTeamScore: 10, awayTeamScore: 3, gameDate: new Date(Date.now() - 3_600_000).toISOString() };
  const board = buildScoreboard({
    season: 2025, now: new Date(), pickCounts: {},
    games: [{ ...data.games[0] as s.ScoringGame, homeTeam: null, awayTeam: null }, { ...live, homeTeam: { id: "h2", name: "H", abbreviation: "H", primaryColor: "", logoUrl: "" }, awayTeam: null }],
    scoring: { ...data, games: [data.games[0], live] }
  });
  const rows = board.ifEndsNow ?? [];
  assert.ok(rows.length > 0);
  assert.deepEqual(rows.filter((r) => r.isHidden).map((r) => r.userId), ["ai"]);
});

// --- every read of players or picks is behind the visibility rule ---

// Comments are stripped first, so a mention in a comment neither triggers nor satisfies the check.
const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const READS_PLAYER_DATA =
  /schema\/(users|picks|scorePredictions|pickSubmissions)\b|query\.(users|picks|scorePredictions|pickSubmissions)\b|loadSeasonScoringData|getSeasonStandings|getScoreboardSnapshot/;
const VISIBILITY = /visibleUsers\(|visibleUserId\(|canSeeHidden|canViewHiddenPlayers|isHidden/;
// Reviewed modules that read players or picks without the filter, and why that is safe.
const REVIEWED: Record<string, string> = {
  "db/schema/_relations.ts": "schema wiring",
  "db/types.ts": "types only",
  "db/utils/visibility.ts": "the rule itself",
  "db/utils/submissions.ts": "the submission rule: reads one player's own row",
  "db/utils/pick-sheet.ts": "the signed-in owner's own sheet",
  "db/utils/score-season-picks.ts": "writes points on every stored pick, hidden players' included, so scoring is identical for all",
  "db/utils/merge-players.ts": "admin merge by id; its route refuses hidden ids for admins who may not see them",
  "db/utils/ingest-games.ts": "scores picks through scoreSeasonPicks",
  "db/utils/season-bracket.ts": "no player data",
  "db/utils/auto-sync.ts": "scores picks through scoreSeasonPicks",
  "db/utils/pick-lock.ts": "no player data",
  "lib/server/viewer.ts": "the signed-in viewer's own row",
  "app/api/picks/me/route.ts": "the signed-in owner's own sheet",
  "app/api/picks/me/submit/route.ts": "the signed-in owner's own sheet",
  "app/api/me/easy-mode/route.ts": "writes the caller's own setting",
  "app/continue/route.ts": "the signed-in player's own submission",
  "proxy.ts": "the signed-in player's own submission"
};

test("every module that reads players or picks applies the hidden-player rule (or is reviewed)", () => {
  const files = ["app/**/*.ts", "app/**/*.tsx", "components/**/*.tsx", "lib/server/*.ts", "db/utils/*.ts", "db/types.ts", "proxy.ts"].flatMap((g) => globSync(g));
  assert.ok(files.length > 50, "the scan should see the app");
  for (const file of files) {
    const name = file.replaceAll("\\", "/");
    const source = stripComments(readFileSync(file, "utf8"));
    if (!READS_PLAYER_DATA.test(source) || name in REVIEWED) continue;
    assert.match(source, VISIBILITY, `${name} reads players or picks without the hidden-player rule; use db/utils/visibility.ts or add it to REVIEWED with a reason`);
  }
});

test("a public route that returns players or picks asks canViewHiddenPlayers()", () => {
  for (const name of ["users/route", "users/[userId]/route", "users/[userId]/history/route", "picks/route", "scoring/route", "standings/route", "standings/all/route", "scoreboard/route", "admin/users/route"]) {
    assert.match(readFileSync(`app/api/${name}.ts`, "utf8"), /canViewHiddenPlayers\(\)/, name);
  }
});
