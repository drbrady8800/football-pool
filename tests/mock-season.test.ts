import test from "node:test";
import assert from "node:assert/strict";
import { getSlotPointValue, resolveMatchups, validateSeasonConfig } from "@/lib/cfp";
import { getSeasonConfig, seasonConfigs, seasonLabel } from "@/config/seasons";
import { MOCK_SEASON, mockSeasonConfig } from "@/config/seasons/mock";
import { normalizePlayerName } from "@/lib/players";
import { buildMockSeason, type GameState, type MockSeason } from "@/db/mock-season/build";

const NOW = new Date("2026-12-10T18:00:00Z");
const live = buildMockSeason(NOW, "live");
const open = buildMockSeason(NOW, "open");
const games = (s: MockSeason, state: GameState) => s.games.filter((g) => g.state === state);

test("the mock config is valid, is 2099, and is not a real season", () => {
  assert.deepEqual(validateSeasonConfig(mockSeasonConfig), []);
  assert.equal(getSeasonConfig(MOCK_SEASON), mockSeasonConfig);
  assert.equal(seasonConfigs.some((c) => c.season === MOCK_SEASON), false);
  assert.equal(seasonLabel(MOCK_SEASON), "Test season");
  assert.equal(seasonLabel(2025), "2025");
});

test("8 bowls and 11 CFP slots; later slots are placeholders", () => {
  for (const s of [live, open]) {
    assert.equal(s.games.length, 19);
    assert.deepEqual(s.games.filter((g) => g.cfpSlot).map((g) => g.cfpSlot), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (const g of s.games) assert.equal(g.pointValue, getSlotPointValue(g.cfpSlot));
    for (const slot of [9, 10, 11]) { const g = s.games.find((x) => x.cfpSlot === slot)!; assert.deepEqual([g.home, g.away], [null, null]); }
  }
});

test("live: games in every state, each state shaped right", () => {
  assert.deepEqual([games(live, "final").length, games(live, "in_progress").length, games(live, "upcoming").length], [7, 2, 10]);
  for (const g of games(live, "final")) { assert.ok(g.winner && g.homeScore !== null && g.awayScore !== null && g.gameDate < NOW); assert.notEqual(g.homeScore, g.awayScore); }
  for (const g of games(live, "in_progress")) { assert.equal(g.winner, null); assert.ok(g.homeScore !== null && g.gameDate < NOW); }
  for (const g of games(live, "upcoming")) { assert.equal(g.winner, null); assert.equal(g.homeScore, null); assert.ok(g.gameDate > NOW); }
  for (const slot of [5, 6, 7, 8]) { const g = live.games.find((x) => x.cfpSlot === slot)!; assert.ok(g.home && g.away); }
});

test("open: nothing has kicked off; quarterfinals know only the bye team", () => {
  assert.equal(games(open, "upcoming").length, 19);
  assert.ok(open.games.every((g) => g.gameDate.getTime() >= NOW.getTime() + 24 * 3600e3));
  for (const slot of [5, 6, 7, 8]) { const g = open.games.find((x) => x.cfpSlot === slot)!; assert.ok(g.home); assert.equal(g.away, null); }
});

test("players: none, some (bowls only), all (bowls + bracket + score)", () => {
  for (const s of [live, open]) {
    const count = (p: string) => s.picks.filter((x) => x.player === p).length;
    assert.deepEqual(s.players.map((p) => [p.name, p.picks, count(p.name)]), [
      ["Mock No Picks", "none", 0], ["Mock Some Picks", "some", 8], ["Mock All Picks", "all", 19],
      ["Mock Favorite", "all", 19], ["Mock Underdog", "all", 19], ["Mock Coinflip", "all", 19]]);
    assert.deepEqual(s.scores.map((x) => x.player), ["Mock All Picks", "Mock Favorite", "Mock Underdog", "Mock Coinflip"]);
    assert.ok(s.players.every((p) => p.email.endsWith("@mock.invalid") && p.name === normalizePlayerName(p.name)));
  }
});

test("every bracket pick fits the player's own earlier picks", () => {
  const bracket = mockSeasonConfig.bracket!;
  for (const player of ["Mock All Picks", "Mock Favorite", "Mock Underdog", "Mock Coinflip"]) {
    const mine = live.picks.filter((p) => p.player === player);
    const winners = Object.fromEntries(mine.filter((p) => p.game.startsWith("cfp-")).map((p) => [Number(p.game.slice(4)), p.winner]));
    const pairs = resolveMatchups(bracket, winners);
    for (let slot = 1; slot <= 11; slot++) {
      const pick = mine.find((p) => p.game === `cfp-${slot}`)!;
      assert.deepEqual([pick.winner, pick.loser].sort(), [...pairs[slot]].sort(), `${player} slot ${slot}`);
    }
  }
});

test("live standings have a spread; the same inputs give the same season", () => {
  const correct = (p: string) => live.picks.filter((x) => x.player === p &&
    live.games.find((g) => g.key === x.game)!.winner === x.winner).length;
  assert.deepEqual(["Mock All Picks", "Mock Favorite", "Mock Underdog", "Mock Coinflip"].map(correct), [7, 4, 3, 0]);
  assert.deepEqual(buildMockSeason(NOW, "live"), live);
});

test("every team is used, named once, and in the config", () => {
  const names = live.teams.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  assert.deepEqual([...names].sort(), [...mockSeasonConfig.teams].sort());
  const used = new Set(live.games.flatMap((g) => [g.home, g.away]).filter(Boolean));
  assert.ok(names.every((n) => used.has(n)));
});

test("full mock sheets are complete (they are submitted); Mock Some Picks is a draft", async () => {
  const { sheetCompleteness } = await import("@/lib/pick-sheet");
  for (const s of [live, open]) {
    const sheetGames = s.games.map((g) => ({ id: g.key, cfpSlot: g.cfpSlot, homeTeamId: g.home, awayTeamId: g.away }));
    const check = (player: string) => sheetCompleteness({
      bracket: mockSeasonConfig.bracket,
      games: sheetGames,
      picks: s.picks.filter((p) => p.player === player).map((p) => ({ gameId: p.game, winningTeamId: p.winner })),
      score: s.scores.find((x) => x.player === player)?.score ?? null
    });
    for (const p of s.players.filter((x) => x.picks === "all")) assert.equal(check(p.name).complete, true, p.name);
    assert.equal(check("Mock Some Picks").complete, false);
  }
});

test("live test season (2098): in flight, locked, scored sheets for everyone", async () => {
  const { buildLiveMockSeason } = await import("@/db/mock-season/build-live");
  const { LIVE_MOCK_SEASON, liveMockSeasonConfig } = await import("@/config/seasons/mock");
  const { sheetCompleteness } = await import("@/lib/pick-sheet");
  const s = buildLiveMockSeason(NOW);
  assert.equal(s.season, LIVE_MOCK_SEASON);
  assert.equal(getSeasonConfig(2098), liveMockSeasonConfig);
  assert.equal(seasonLabel(2098), "Live test season");
  assert.deepEqual([games(s, "final").length, games(s, "in_progress").length, games(s, "upcoming").length], [10, 2, 7]);
  assert.ok(Math.min(...s.games.map((g) => g.gameDate.getTime())) < NOW.getTime(), "locked");
  for (const g of games(s, "final")) { assert.ok(g.winner && g.gameDate < NOW); assert.notEqual(g.homeScore, g.awayScore); }
  for (const g of games(s, "upcoming").filter((x) => x.cfpSlot === 8)) assert.ok(g.home && g.away && g.gameDate > NOW);
  assert.deepEqual([9, 10, 11].map((slot) => s.games.find((g) => g.cfpSlot === slot)!.away), [null, null, null]);
  const sheetGames = s.games.map((g) => ({ id: g.key, cfpSlot: g.cfpSlot, homeTeamId: g.home, awayTeamId: g.away }));
  for (const p of s.players) {
    assert.equal(p.picks, "all");
    const mine = s.picks.filter((x) => x.player === p.name);
    assert.equal(mine.length, 19);
    assert.equal(sheetCompleteness({ bracket: liveMockSeasonConfig.bracket, games: sheetGames, picks: mine.map((x) => ({ gameId: x.game, winningTeamId: x.winner })), score: s.scores.find((x) => x.player === p.name)!.score }).complete, true, p.name);
  }
  // Points on decided games (what scoreSeasonPicks writes): 1 per bowl / first round, 2 per quarterfinal.
  const points = (name: string) => s.picks.filter((x) => x.player === name).reduce((sum, x) => {
    const g = s.games.find((y) => y.key === x.game)!;
    return sum + (g.state === "final" && g.winner === x.winner ? g.pointValue : 0);
  }, 0);
  assert.deepEqual(s.players.map((p) => points(p.name)), [11, 7, 7, 6, 5, 1]);
  assert.deepEqual(buildLiveMockSeason(NOW), s);
});
