// Builds the made-up 2098 "Live test season": mid-bowl-season, relative to `now`.
// Pure like build.ts. Picks are locked, 10 of 19 games are final, 2 are in
// progress, the rest are ahead. Every player has a full submitted sheet.
import { getSlotPointValue, resolveMatchups } from "@/lib/cfp";
import { LIVE_MOCK_SEASON, MOCK_EMAIL_DOMAIN, mockSeasonConfig } from "@/config/seasons/mock";
import { BOWL_NAMES, DAY, HOUR, TEAM_STYLE, topOfHour, type MockGame, type MockPick, type MockPlayer, type MockSeason } from "@/db/mock-season/build";

type Side = "H" | "A";

// Final results so far. Bowls 1-4, first round 1-4, quarterfinals 5-6.
const BOWL_RESULTS: [number, number][] = [[31, 24], [17, 28], [27, 20], [24, 21]];
const CFP_RESULTS: [number, number][] = [[34, 17], [21, 30], [38, 14], [20, 27], [28, 17], [10, 24]];

// Per player: 8 bowl sides, then 11 bracket sides (read against the player's own earlier bracket picks).
// Score after the decided games (4 bowls, 4 first-round at 1, 2 quarterfinals at 2): 11, 7, 7, 6, 5, 1.
const SHEETS: { name: string; bowls: string; bracket: string; tiebreaker: number }[] = [
  { name: "Mock All Picks", bowls: "HAHHHHAH", bracket: "HAAAHAHHHHH", tiebreaker: 52 },   // leader
  { name: "Mock Favorite", bowls: "HHHHHHHH", bracket: "HHHHHHHHHHH", tiebreaker: 45 },    // tied for 2nd
  { name: "Mock Some Picks", bowls: "HAHAAAHA", bracket: "HAAHHHHHHAH", tiebreaker: 38 },  // tied for 2nd
  { name: "Mock No Picks", bowls: "AAHAHAHA", bracket: "HAHAAHHHAAA", tiebreaker: 61 },    // behind, bracket alive: can catch up
  { name: "Mock Underdog", bowls: "AAAAAAAA", bracket: "AAAAAAAAAAA", tiebreaker: 33 },
  { name: "Mock Coinflip", bowls: "AHAHAHAH", bracket: "AHAHAHHAHHH", tiebreaker: 70 }    // out of it: bracket dead
];

export function buildLiveMockSeason(now: Date): MockSeason {
  const base = topOfHour(now);
  const at = (offsetMs: number) => new Date(base + offsetMs);
  const bracket = mockSeasonConfig.bracket!;
  const teamNames = mockSeasonConfig.teams;

  const teams = teamNames.map((name, i) => ({
    name,
    abbreviation: TEAM_STYLE[i][0],
    mascot: TEAM_STYLE[i][1],
    primaryColor: TEAM_STYLE[i][2],
    secondaryColor: TEAM_STYLE[i][3]
  }));

  const blank = { homeScore: null, awayScore: null, winner: null } as const;
  const games: MockGame[] = [];

  // Bowls: 1-4 final, 5 in progress, 6-8 ahead.
  const bowlOffsets = [-6 * DAY, -5 * DAY, -4 * DAY, -3 * DAY, -1 * HOUR, 1 * DAY, 2 * DAY, 3 * DAY];
  for (let i = 0; i < 8; i++) {
    const home = teamNames[12 + 2 * i];
    const away = teamNames[13 + 2 * i];
    const game: MockGame = { key: `bowl-${i + 1}`, name: BOWL_NAMES[i], cfpSlot: null, pointValue: getSlotPointValue(null), gameDate: at(bowlOffsets[i]), state: "upcoming", home, away, ...blank };
    if (i < 4) {
      const [h, a] = BOWL_RESULTS[i];
      Object.assign(game, { state: "final", homeScore: h, awayScore: a, winner: h > a ? home : away });
    } else if (i === 4) {
      Object.assign(game, { state: "in_progress", homeScore: 10, awayScore: 13 });
    }
    games.push(game);
  }

  // Bracket: slots 1-6 final (later teams come from the winners), 7 in progress, 8 next, then the rest.
  const cfpOffsets = [-4 * DAY, -4 * DAY, -4 * DAY, -4 * DAY, -1 * DAY, -1 * DAY, -30 * 60e3, 6 * HOUR, 7 * DAY, 7 * DAY, 14 * DAY];
  const winners: Partial<Record<number, string>> = {};
  for (const s of bracket) {
    const pair = resolveMatchups(bracket, winners)[s.slot];
    const game: MockGame = { key: `cfp-${s.slot}`, name: s.name, cfpSlot: s.slot, pointValue: getSlotPointValue(s.slot), gameDate: at(cfpOffsets[s.slot - 1]), state: "upcoming", home: pair[0], away: pair[1], ...blank };
    if (s.slot <= 6) {
      const [h, a] = CFP_RESULTS[s.slot - 1];
      const winner = (h > a ? pair[0] : pair[1])!;
      winners[s.slot] = winner;
      Object.assign(game, { state: "final", homeScore: h, awayScore: a, winner });
    } else if (s.slot === 7) {
      Object.assign(game, { state: "in_progress", homeScore: 14, awayScore: 10 });
    }
    games.push(game);
  }

  const players: MockPlayer[] = SHEETS.map(({ name }) => ({ name, email: `${name.toLowerCase().replace(/ /g, "-")}@${MOCK_EMAIL_DOMAIN}`, picks: "all" }));

  const picks: MockPick[] = [];
  for (const sheet of SHEETS) {
    for (let n = 1; n <= 8; n++) {
      const g = games[n - 1];
      const home = sheet.bowls[n - 1] as Side === "H";
      picks.push({ player: sheet.name, game: g.key, winner: (home ? g.home : g.away)!, loser: (home ? g.away : g.home)! });
    }
    const mine: Partial<Record<number, string>> = {};
    for (let slot = 1; slot <= 11; slot++) {
      const pair = resolveMatchups(bracket, mine)[slot] as [string, string];
      const idx = sheet.bracket[slot - 1] === "H" ? 0 : 1;
      mine[slot] = pair[idx];
      picks.push({ player: sheet.name, game: `cfp-${slot}`, winner: pair[idx], loser: pair[1 - idx] });
    }
  }

  return { season: LIVE_MOCK_SEASON, teams, games, players, picks, scores: SHEETS.map((s) => ({ player: s.name, score: s.tiebreaker })) };
}
