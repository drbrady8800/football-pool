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
  rows, teams, users: [{ id: "amy", name: "Amy" }], games, picks: [], scores: [], submissions: [], ...o });
const pick = (r: ReturnType<typeof run>, gameId: string, i = 0) => r.players[i].picks.find((p) => p.gameId === gameId);

test("a full row: 12 picks, losers from the bracket, score", () => {
  const r = run([full("Amy")]);
  assert.deepEqual([r.players[0].userId, r.players[0].picks.length, r.players[0].score], ["amy", 12, 50]);
  assert.deepEqual(pick(r, "bowl"), { gameId: "bowl", winningTeamId: "Navy", losingTeamId: "Cincinnati" });
  assert.deepEqual([pick(r, "s1")!.losingTeamId, pick(r, "s5")!.losingTeamId, pick(r, "s9")!.losingTeamId, pick(r, "s11")!.losingTeamId],
    ["Oklahoma", "Ohio State", "Ole Miss", "Miami"]);
  assert.equal(r.report.added, 12);
});

test("all or nothing: a row missing any pick is skipped and the missing picks are named", () => {
  const r = run([full("Amy", { [BOWL]: "", Score: " " }), full("Bob", { "CFP Game 4": "" }), full("Cy")]);
  assert.deepEqual(r.players.map((p) => p.name), ["Cy"]);
  assert.match(r.report.skipped[0].reason, /Navy vs Cincinnati.*championship total score/);
  assert.match(r.report.skipped[1].reason, /CFP Game 4/);
  const { [BOWL]: _, ...noBowl } = full("Amy");
  assert.match(run([noBowl]).report.skipped[0].reason, /Navy vs Cincinnati/);
  assert.match(run([{ Name: "Amy", [BOWL]: "Navy", Score: "50" }]).report.skipped[0].reason, /the whole CFP bracket/);
  assert.throws(() => run([(({ Score: _s, ...x }) => x)(full("Amy"))]), PicksImportError);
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
test("a sheet submitted on the site is final; a site draft is replaced by a complete row", () => {
  const submitted = run([full("Amy")], { picks: [site("bowl", "Cincinnati")], submissions: [{ userId: "amy", source: "site" as const }] });
  assert.deepEqual(submitted.players, []);
  assert.match(submitted.report.skipped[0].reason, /submitted on the site/);
  const draft = run([full("Amy")], { picks: [site("bowl", "Cincinnati")] });
  assert.deepEqual([pick(draft, "bowl")!.winningTeamId, draft.players[0].score], ["Navy", 50]);
  const csv = run([full("Amy")], { submissions: [{ userId: "amy", source: "csv" as const }] });
  assert.equal(csv.players.length, 1);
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
  ["no Score column", [{ Name: "Amy", [BOWL]: "Navy" }], {}],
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
