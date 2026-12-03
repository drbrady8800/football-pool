import test from "node:test";
import assert from "node:assert/strict";
import { planGameSync, type SyncGame } from "@/lib/game-sync";
import { getSeasonConfig, NoSeasonConfigError, requireSeasonConfig } from "@/config/seasons";

const config = { ...getSeasonConfig(2025)!, closed: false };
const teamIds = new Map(config.teams.map((t) => [t, t])); // id = name
const D = "2025-12-30T18:00:00Z";
const row = (id: string, o: Partial<SyncGame> = {}): SyncGame => ({ id, season: 2025, name: "Some Bowl", gameDate: new Date(D),
  homeTeamId: null, awayTeamId: null, winningTeamId: null, homeTeamScore: null, awayTeamScore: null,
  isComplete: false, cfpSlot: null, pointValue: 1, ...o });
const api = (homeTeam: string, awayTeam: string, o: object = {}) => ({ season: 2025, startDate: D, completed: false,
  homeTeam, awayTeam, homePoints: null, awayPoints: null, notes: "College Football Playoff game", ...o }) as any;
const run = (dbGames: SyncGame[], apiGames: any[] = [], o: object = {}) =>
  planGameSync({ config, teamIds, dbGames, apiGames, insert: true, ...o });
const apply = (db: SyncGame[], p: ReturnType<typeof run>): SyncGame[] => [
  ...db.map((g) => ({ ...g, ...p.updates.find((u) => u.id === g.id)?.set })),
  ...p.inserts.map((g, i) => ({ ...g, id: `s${g.cfpSlot ?? `new${i}`}` }))];
const fresh = apply([], run([]));
const slot = (db: SyncGame[], n: number) => db.find((g) => g.cfpSlot === n)!;
const teams = (g: SyncGame) => [g.homeTeamId, g.awayTeamId];
const done = (db: SyncGame[], n: number, w: string, o: Partial<SyncGame> = {}) =>
  db.map((g) => g.cfpSlot === n ? { ...g, isComplete: true, winningTeamId: w, ...o } : g);

test("empty season: eleven placeholders with known teams, values and kickoffs", () => {
  assert.deepEqual(fresh.map((g) => g.pointValue), [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 4]);
  assert.deepEqual([1, 5, 11].map((n) => teams(slot(fresh, n))), [["Oklahoma", "Alabama"], ["Ohio State", null], [null, null]]);
  assert.equal(slot(fresh, 11).gameDate.toISOString(), "2026-01-20T00:30:00.000Z");
});
test("syncing again changes nothing", () => {
  const p = run(fresh);
  assert.deepEqual([p.inserts, p.updates, p.warnings], [[], [], []]);
});
test("a CFBD game fills the slot its teams belong to, whatever its date or name says", () => {
  const p = run(fresh, [api("Indiana", "Oregon", { startDate: "2026-01-09T00:30:00Z", notes: slot(fresh, 9).name }),
                        api("Ole Miss", "Miami", { startDate: "2026-01-09T00:30:00Z" })]);
  const db = apply(fresh, p);
  assert.equal(p.inserts.length, 0);
  assert.deepEqual([9, 10].map((n) => teams(slot(db, n))), [["Ole Miss", "Miami"], ["Indiana", "Oregon"]]);
});
test("undecided opponents are ignored", () => {
  const p = run(fresh, [api("Indiana", "TBD"), api("TBD", "TBD"), api(null as any, null as any)]);
  assert.deepEqual([p.inserts, p.updates], [[], []]);
});
test("the winner of a completed game moves on; a leader in progress does not", () => {
  const lead = fresh.map((g) => g.cfpSlot === 1 ? { ...g, winningTeamId: "Alabama", homeTeamScore: 3, awayTeamScore: 9 } : g);
  assert.deepEqual(teams(slot(apply(lead, run(lead)), 7)), ["Indiana", null]);
  const won = done(fresh, 1, "Alabama");
  assert.deepEqual(teams(slot(apply(won, run(won)), 7)), ["Indiana", "Alabama"]);
});
test("a result arriving in this sync fills the next round in the same sync", () => {
  const db = apply(fresh, run(fresh, [api("Oklahoma", "Alabama", { completed: true, homePoints: 24, awayPoints: 34 })]));
  assert.deepEqual([slot(db, 1).winningTeamId, ...teams(slot(db, 7))], ["Alabama", "Indiana", "Alabama"]);
});
test("a corrected result replaces the wrong team in an unplayed slot; home/away order alone does not", () => {
  const wrong = done(fresh, 1, "Oklahoma").map((g) => g.cfpSlot === 7 ? { ...g, homeTeamId: "Indiana", awayTeamId: "Alabama" } : g);
  assert.deepEqual(teams(slot(apply(wrong, run(wrong)), 7)), ["Indiana", "Oklahoma"]);
  const swapped = done(fresh, 1, "Alabama").map((g) => g.cfpSlot === 7 ? { ...g, homeTeamId: "Alabama", awayTeamId: "Indiana" } : g);
  assert.equal(run(swapped).updates.length, 0);
});
test("a game that contradicts a finished feeder is skipped with a warning", () => {
  const won = done(fresh, 1, "Alabama");
  const p = run(won, [api("Indiana", "Oklahoma")]);
  assert.match(p.warnings.join(), /slot 7/i);
  assert.ok(!apply(won, p).some((g) => g.cfpSlot === 7 && g.awayTeamId === "Oklahoma"));
});
test("a completed slot is never given other teams", () => {
  const db = done(fresh, 1, "Alabama", { awayTeamId: "Duke", winningTeamId: "Duke" });
  const p = run(db, [api("Oklahoma", "Alabama", { completed: true, homePoints: 1, awayPoints: 2 })]);
  assert.equal(p.updates.filter((u) => u.id === slot(db, 1).id).length, 0);
  assert.match(p.warnings.join(), /slot 1/i);
});
test("a row the old code inserted without a slot is adopted, not duplicated", () => {
  const old = row("old", { homeTeamId: "Indiana", awayTeamId: "Alabama", name: "College Football Playoff Quarterfinal" });
  const p = run([old], [api("Indiana", "Alabama")]);
  assert.equal(p.inserts.length, 10);
  assert.deepEqual([p.updates.find((u) => u.id === "old")?.set.cfpSlot, p.updates.find((u) => u.id === "old")?.set.pointValue], [7, 2]);
});
test("bowls: matched within the season only, either orientation; new ones worth 1", () => {
  const bowl = api("Navy", "Cincinnati", { notes: "Liberty Bowl" });
  const lastYear = row("ly", { season: 2024, homeTeamId: "Navy", awayTeamId: "Cincinnati" });
  const made = run([...fresh, lastYear], [bowl]).inserts;
  assert.deepEqual(made.map((g) => [g.name, g.cfpSlot, g.pointValue]), [["Liberty Bowl", null, 1]]);
  const now = row("now", { homeTeamId: "Cincinnati", awayTeamId: "Navy", name: "Liberty Bowl" });
  assert.deepEqual(run([...fresh, now], [bowl]).inserts, []);
});
test("update: same-day kickoff change is written, null notes keep the name, a hand-set value survives", () => {
  const g = row("g", { homeTeamId: "Navy", awayTeamId: "Cincinnati", name: "Liberty Bowl", pointValue: 3 });
  const [u] = run([...fresh, g], [api("Navy", "Cincinnati", { notes: null, startDate: "2025-12-30T20:00:00Z" })]).updates;
  assert.deepEqual(u, { id: "g", set: { gameDate: new Date("2025-12-30T20:00:00Z") } });
});
test("insert: false creates nothing", () => {
  assert.deepEqual(run([], [api("Navy", "Cincinnati", { notes: "Liberty Bowl" })], { insert: false }).inserts, []);
});
test("no bracket yet: bowls sync, CFP games wait with a warning", () => {
  const p = run([], [api("Navy", "Cincinnati", { notes: "Liberty Bowl" }), api("Oklahoma", "Alabama")], { config: { ...config, bracket: null } });
  assert.deepEqual(p.inserts.map((g) => g.name), ["Liberty Bowl"]);
  assert.match(p.warnings.join(), /bracket/i);
});
const mayo = row("m", { homeTeamId: "Mississippi State", awayTeamId: "Wake Forest", homeTeamScore: 29, awayTeamScore: 43, isComplete: true, name: "Duke's Mayo Bowl" });
const mayoApi = api("Mississippi State", "Wake Forest", { completed: true, homePoints: 29, awayPoints: 43, notes: "Duke's Mayo Bowl" });
test("a complete game without a winner gets one from its scores, with or without CFBD", () => {
  for (const games of [[mayoApi], []]) {
    assert.equal(run([...fresh, mayo], games).updates.find((u) => u.id === "m")?.set.winningTeamId, "Wake Forest");
  }
});
test("closed season: a complete game is reported, not changed", () => {
  const p = run([...fresh, mayo], [{ ...mayoApi, homePoints: 50 }], { config: { ...config, closed: true } });
  assert.equal(p.updates.find((u) => u.id === "m"), undefined);
  assert.match(p.warnings.join(), /Duke's Mayo Bowl/);
});
test("closed season: an unfinished game still syncs", () => {
  const p = run(fresh, [api("Oklahoma", "Alabama", { completed: true, homePoints: 24, awayPoints: 34 })], { config: { ...config, closed: true } });
  assert.equal(slot(apply(fresh, p), 1).winningTeamId, "Alabama");
});
test("complete without two scores is not complete yet", () => {
  const p = run(fresh, [api("Oklahoma", "Alabama", { completed: true, homePoints: 24 })]);
  assert.equal(slot(apply(fresh, p), 1).isComplete, false);
  assert.match(p.warnings.join(), /score/);
});
test("a config team missing from the database is named, not thrown", () => {
  const p = run(fresh, [], { teamIds: new Map([...teamIds].filter(([t]) => t !== "Navy")) });
  assert.match(p.warnings.join(), /Navy/);
});
test("a season without a config names the file to add", () => {
  assert.equal(requireSeasonConfig(2025).season, 2025);
  assert.throws(() => requireSeasonConfig(2027), (e: unknown) => e instanceof NoSeasonConfigError &&
    e.message === "No config for season 2027. Add config/seasons/2027.ts.");
});
test("a game in progress has no winner, even with a lead; its scores are kept", () => {
  const db = apply(fresh, run(fresh, [api("Oklahoma", "Alabama", { homePoints: 3, awayPoints: 9 })]));
  assert.deepEqual([slot(db, 1).winningTeamId, slot(db, 1).homeTeamScore, slot(db, 1).awayTeamScore], [null, 3, 9]);
});
test("an early winner left by the old rule is cleared while the game is unfinished", () => {
  const early = fresh.map((g) => g.cfpSlot === 1 ? { ...g, winningTeamId: "Alabama", homeTeamScore: 3, awayTeamScore: 9 } : g);
  const p = run(early, [api("Oklahoma", "Alabama", { homePoints: 10, awayPoints: 9 })]);
  assert.equal(p.updates.find((u) => u.id === slot(early, 1).id)?.set.winningTeamId, null);
});
test("a tie at full time is no winner until CFBD says completed with different scores", () => {
  const db = apply(fresh, run(fresh, [api("Oklahoma", "Alabama", { homePoints: 21, awayPoints: 21 })]));
  assert.equal(slot(db, 1).winningTeamId, null);
});
