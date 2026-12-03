import test from "node:test";
import assert from "node:assert/strict";
import { planPicksImport, PicksImportError } from "@/lib/picks-import";
import { getSeasonConfig } from "@/config/seasons";

const config = getSeasonConfig(2025)!;
const teams = config.teams.map((name) => ({ id: name, name }));
const games = [...config.bracket!.map((s) => ({ id: `s${s.slot}`, cfpSlot: s.slot as number | null, homeTeamId: null as string | null, awayTeamId: null as string | null })),
  { id: "bowl", cfpSlot: null, homeTeamId: "Navy", awayTeamId: "Cincinnati" }];
const BOWL = "Cincinnati vs Navy";
const cfp = ["Alabama", "Miami", "Ole Miss", "Oregon", "Miami", "Oregon", "Indiana", "Ole Miss", "Miami", "Indiana", "Indiana"];
const full = (Name: string, o: Record<string, string> = {}): Record<string, string> => ({
  Name, [BOWL]: "Navy", ...Object.fromEntries(cfp.map((t, i) => [`CFP Game ${i + 1}`, t])), Score: "50", ...o });
const run = (rows: Record<string, string>[], o: object = {}) => planPicksImport({ season: 2025, bracket: config.bracket, columns: Object.keys(rows[0] ?? { Name: "" }),
  rows, teams, users: [{ id: "amy", name: "Amy" }], games, picks: [], scores: [], ...o });
const pick = (r: ReturnType<typeof run>, gameId: string, i = 0) => r.players[i].picks.find((p) => p.gameId === gameId);

test("a full row: 12 picks, losers from the bracket, score", () => {
  const r = run([full("Amy")]);
  assert.deepEqual([r.players[0].userId, r.players[0].picks.length, r.players[0].score], ["amy", 12, 50]);
  assert.deepEqual(pick(r, "bowl"), { gameId: "bowl", winningTeamId: "Navy", losingTeamId: "Cincinnati" });
  assert.deepEqual([pick(r, "s1")!.losingTeamId, pick(r, "s5")!.losingTeamId, pick(r, "s9")!.losingTeamId, pick(r, "s11")!.losingTeamId],
    ["Oklahoma", "Ohio State", "Ole Miss", "Miami"]);
  assert.equal(r.report.added, 12);
});

test("blank cells, missing columns and missing players leave stored picks alone", () => {
  const stored = [{ userId: "amy", gameId: "bowl", winningTeamId: "Cincinnati", source: "csv" as const }, { userId: "bob", gameId: "bowl", winningTeamId: "Navy", source: "csv" as const }];
  const users = [{ id: "amy", name: "Amy" }, { id: "bob", name: "Bob" }];
  const blank = run([full("Amy", { [BOWL]: "", Score: " " })], { picks: stored, users });
  assert.deepEqual([pick(blank, "bowl"), blank.players[0].score, blank.report.changed], [undefined, null, []]);
  assert.deepEqual(blank.report.notInFile, ["Bob"]);
  assert.ok(blank.report.warnings.includes("2 blank cells ignored"));
  assert.ok(!run([full("Amy")]).report.warnings.some((w) => /blank/.test(w)));
  const { [BOWL]: _, ...noBowl } = full("Amy");
  assert.equal(pick(run([noBowl], { picks: stored, users }), "bowl"), undefined);
});

test("only-bowls files work; a partly filled bracket skips the player", () => {
  assert.equal(run([{ Name: "Amy", [BOWL]: "Navy", Score: "50" }]).players[0].picks.length, 1);
  const r = run([full("Amy", { "CFP Game 4": "" })]);
  assert.deepEqual([r.players, r.report.skipped[0].row], [[], 2]);
  assert.match(r.report.skipped[0].reason, /CFP Game 4/);
});

test("a pick that fits the player's bracket is accepted even when other teams played the game", () => {
  const played = games.map((g) => g.cfpSlot === 9 ? { ...g, homeTeamId: "Georgia", awayTeamId: "Texas A&M" } : g);
  assert.equal(pick(run([full("Amy")], { games: played }), "s9")!.winningTeamId, "Miami");
});

test("replacing a stored pick or score is reported, repeating it is not", () => {
  const r = run([full("Amy")], { picks: [{ userId: "amy", gameId: "bowl", winningTeamId: "Cincinnati", source: "csv" }, { userId: "amy", gameId: "s1", winningTeamId: "Alabama", source: "csv" }], scores: [{ userId: "amy", score: 44, source: "csv" }] });
  assert.deepEqual(r.report.changed, [{ player: "Amy", game: BOWL, from: "Cincinnati", to: "Navy" }, { player: "Amy", game: "Championship total score", from: "44", to: "50" }]);
  assert.deepEqual([r.report.unchanged, r.report.added], [1, 10]);
});

for (const [label, o, reason] of [
  ["team not in the game", { [BOWL]: "Duke" }, /Duke/],
  ["unknown team", { "CFP Game 1": "Alabam" }, /Alabam/],
  ["first-round team from another game", { "CFP Game 1": "Miami" }, /CFP Game 1/],
  ["winner the player already eliminated", { "CFP Game 11": "Oregon" }, /CFP Game 11/],
  ["score that is not a whole number", { Score: "51.5" }, /Score/],
  ["score with words", { Score: "51 points" }, /Score/]
] as [string, Record<string, string>, RegExp][]) {
  test(`bad row skips that player only: ${label}`, () => {
    const r = run([full("Amy", o), full("Zed")]);
    assert.deepEqual([r.players.map((p) => p.name), r.report.skipped.map((s) => [s.row, s.player])], [["Zed"], [[2, "Amy"]]]);
    assert.match(r.report.skipped[0].reason, reason);
  });
}

test("names match ignoring case and outer spaces; blank rows are skipped; new names are normalized", () => {
  const users = [{ id: "c1", name: "Curtis" }, { id: "amy", name: "Amy" }];
  assert.deepEqual(["Curtis", "Curtis ", "CURTIS", " amy "].map((n) => run([full(n)], { users }).players[0].userId), ["c1", "c1", "c1", "amy"]);
  assert.equal(run([full(" ")]).report.skipped[0].row, 2);
  const r = run([full(" New Guy ")]);
  assert.deepEqual([r.players[0].userId, r.players[0].name, r.report.newPlayers], [null, "New Guy", ["New Guy"]]);
});

const site = (gameId: string, winningTeamId: string) => ({ userId: "amy", gameId, winningTeamId, source: "site" as const });
test("a pick or score entered on the site is kept, and reported when the file differs", () => {
  const r = run([full("Amy")], { picks: [site("bowl", "Cincinnati")], scores: [{ userId: "amy", score: 44, source: "site" as const }] });
  assert.deepEqual([pick(r, "bowl"), r.players[0].score, r.report.changed, r.report.added], [undefined, null, [], 11]);
  assert.ok(r.report.warnings.includes("Amy, Cincinnati vs Navy: kept Cincinnati, picked on the site (file says Navy)"));
  assert.ok(r.report.warnings.includes("Amy, championship total score: kept 44, entered on the site (file says 50)"));
  assert.deepEqual(run([full("Amy")], { picks: [site("bowl", "Navy")], scores: [{ userId: "amy", score: 50, source: "site" as const }] }).report.warnings, []);
});
test("one CFP pick made on the site keeps that player's whole bracket from the file out", () => {
  const r = run([full("Amy")], { picks: [site("s1", "Oklahoma")] });
  assert.deepEqual(r.players[0].picks.map((p) => p.gameId), ["bowl"]);
  assert.ok(r.report.warnings.includes("Amy, CFP bracket: kept the picks made on the site"));
});

test("the same player twice: last row wins, with a warning, even when that row is bad", () => {
  const r = run([full("Amy"), full("amy", { [BOWL]: "Cincinnati" })]);
  assert.deepEqual([r.players.length, pick(r, "bowl")!.winningTeamId], [1, "Cincinnati"]);
  assert.match(r.report.warnings.join(), /rows 2 and 3/);
  assert.deepEqual(run([full("Amy"), full("Amy", { Score: "x" })]).players, []);
});

for (const [label, rows, o] of [
  ["no rows", [], {}],
  ["no Name column", [{ Who: "Amy", [BOWL]: "Navy" }], {}],
  ["no game columns", [{ Name: "Amy", Score: "5" }], {}],
  ["unknown team in a header", [{ Name: "Amy", "Navy vs Cincinati": "Navy" }], {}],
  ["no such game this season", [{ Name: "Amy", "Navy vs Duke": "Navy" }], {}],
  ["two columns for one game", [{ Name: "Amy", [BOWL]: "Navy", "Navy vs Cincinnati": "Navy" }], {}],
  ["a column repeated", [{ Name: "Amy", [BOWL]: "Navy" }], { columns: ["Name", BOWL, BOWL] }],
  ["ten CFP columns", [(({ "CFP Game 11": _, ...r }) => r)(full("Amy"))], {}],
  ["CFP columns without a bracket", [full("Amy")], { bracket: null }],
  ["CFP columns before the games exist", [full("Amy")], { games: games.slice(-1) }],
  ["a CFP game as a bowl column", [{ Name: "Amy", "Oklahoma vs Alabama": "Alabama" }], { games: [{ id: "s1", cfpSlot: 1, homeTeamId: "Oklahoma", awayTeamId: "Alabama" }] }]
] as [string, Record<string, string>[], object][]) {
  test(`whole file rejected: ${label}`, () => {
    assert.throws(() => run(rows, o), PicksImportError);
  });
}
