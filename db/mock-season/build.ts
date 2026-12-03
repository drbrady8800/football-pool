// Builds the made-up 2099 season as plain data. Pure: no database, no clock,
// no environment. The seed script writes it; the tests pin it.
import { getSlotPointValue, resolveMatchups } from "@/lib/cfp";
import { MOCK_EMAIL_DOMAIN, MOCK_SEASON, mockSeasonConfig } from "@/config/seasons/mock";

export type MockPhase = "live" | "open";
export type GameState = "final" | "in_progress" | "upcoming";
export type MockTeam = { name: string; abbreviation: string; mascot: string; primaryColor: string; secondaryColor: string };
export type MockGame = {
  key: string;
  name: string;
  cfpSlot: number | null;
  pointValue: number;
  gameDate: Date;
  state: GameState;
  home: string | null;
  away: string | null;
  homeScore: number | null;
  awayScore: number | null;
  winner: string | null;
};
export type MockPlayer = { name: string; email: string; picks: "none" | "some" | "all" };
export type MockPick = { player: string; game: string; winner: string; loser: string };
export type MockSeason = {
  season: number;
  teams: MockTeam[];
  games: MockGame[];
  players: MockPlayer[];
  picks: MockPick[];
  scores: { player: string; score: number }[];
};

export const HOUR = 3600e3;
export const DAY = 24 * HOUR;

export const TEAM_STYLE: [string, string, string, string][] = [
  ["HRB", "Mariners", "#0b3d5c", "#f2c14e"],
  ["RMA", "Coyotes", "#a63a2a", "#f4e3c1"],
  ["IRG", "Miners", "#3b3f46", "#d98e32"],
  ["CFT", "Falcons", "#1f5f3f", "#e8e8e8"],
  ["SLT", "Scorpions", "#7a4e9c", "#f0e68c"],
  ["NGT", "Wardens", "#264653", "#e9c46a"],
  ["PNH", "Foresters", "#2d6a4f", "#d8f3dc"],
  ["GRR", "Boulders", "#6c757d", "#ffb703"],
  ["CPV", "Smelters", "#b5651d", "#1d3557"],
  ["LKS", "Anglers", "#0077b6", "#caf0f8"],
  ["PRU", "Drovers", "#8d6e63", "#fff3b0"],
  ["BLF", "Herons", "#1d4e89", "#f6f6f6"],
  ["AMC", "Corsairs", "#c77d0a", "#3a2a14"],
  ["THL", "Thistles", "#6a4c93", "#c8b6e2"],
  ["STB", "Masons", "#5c677d", "#e0e1dd"],
  ["MSL", "Lichens", "#4f772d", "#ecf39e"],
  ["DLB", "Rapids", "#0096c7", "#023e8a"],
  ["FXC", "Foxes", "#d1495b", "#edae49"],
  ["IRW", "Lumberjacks", "#774936", "#edc4b3"],
  ["JNS", "Junipers", "#386641", "#a7c957"],
  ["KSP", "Kestrels", "#9d0208", "#ffba08"],
  ["LNB", "Lamplighters", "#e85d04", "#03071e"],
  ["MPC", "Sugarmakers", "#bc4749", "#f2e8cf"],
  ["NTH", "Owls", "#212f45", "#98c1d9"],
  ["OKT", "Acorns", "#606c38", "#fefae0"],
  ["QRH", "Quarrymen", "#495057", "#adb5bd"],
  ["RVP", "Ravens", "#10002b", "#c77dff"],
  ["SMP", "Drifters", "#ca6702", "#001219"]
];

export const BOWL_NAMES = ["Harbor Bowl", "Lantern Bowl", "Cedar Bowl", "Prairie Bowl", "Copper Bowl", "Thistle Bowl", "Fox Creek Bowl", "Juniper Bowl"];

type Outcome = { home: number; away: number; winner: "home" | "away" };

// Final results used by the live phase; "all picks" copies them.
const BOWL_FINALS: Outcome[] = [
  { home: 31, away: 24, winner: "home" },
  { home: 17, away: 28, winner: "away" },
  { home: 27, away: 20, winner: "home" }
];
const CFP_FINALS: Outcome[] = [
  { home: 34, away: 17, winner: "home" },
  { home: 21, away: 30, winner: "away" },
  { home: 38, away: 14, winner: "home" },
  { home: 20, away: 27, winner: "away" }
];

export const topOfHour = (now: Date) => Math.floor(now.getTime() / HOUR) * HOUR;

export function buildMockSeason(now: Date, phase: MockPhase): MockSeason {
  const base = topOfHour(now);
  const at = (offsetMs: number) => new Date(base + offsetMs);
  const bracket = mockSeasonConfig.bracket!;
  const live = phase === "live";
  const teamNames = mockSeasonConfig.teams;

  const teams: MockTeam[] = teamNames.map((name, i) => ({
    name,
    abbreviation: TEAM_STYLE[i][0],
    mascot: TEAM_STYLE[i][1],
    primaryColor: TEAM_STYLE[i][2],
    secondaryColor: TEAM_STYLE[i][3]
  }));

  // What the live phase has decided so far: first-round winners only.
  const liveWinners: Partial<Record<number, string>> = {};
  const firstRound = resolveMatchups(bracket, {});
  CFP_FINALS.forEach((o, i) => {
    const pair = firstRound[i + 1];
    liveWinners[i + 1] = (o.winner === "home" ? pair[0] : pair[1])!;
  });
  const liveMatchups = resolveMatchups(bracket, liveWinners);

  const blank = { homeScore: null, awayScore: null, winner: null } as const;
  const games: MockGame[] = [];

  // Bowls 1-8 use teams 13-28, home then away.
  const bowlOffsets = live
    ? [-3 * DAY, -2 * DAY, -1 * DAY, -1 * HOUR, 1 * DAY, 2 * DAY, 3 * DAY, 4 * DAY]
    : [...Array(8)].map((_, i) => 2 * DAY + Math.round((i * 4 * DAY) / 7 / HOUR) * HOUR);
  for (let i = 0; i < 8; i++) {
    const home = teamNames[12 + 2 * i];
    const away = teamNames[13 + 2 * i];
    const game: MockGame = {
      key: `bowl-${i + 1}`,
      name: BOWL_NAMES[i],
      cfpSlot: null,
      pointValue: getSlotPointValue(null),
      gameDate: at(bowlOffsets[i]),
      state: "upcoming",
      home,
      away,
      ...blank
    };
    if (live && i < 3) {
      const o = BOWL_FINALS[i];
      Object.assign(game, { state: "final", homeScore: o.home, awayScore: o.away, winner: o.winner === "home" ? home : away });
    } else if (live && i === 3) {
      Object.assign(game, { state: "in_progress", homeScore: 14, awayScore: 10 });
    }
    games.push(game);
  }

  const cfpOffsets = live
    ? [-2 * DAY, -2 * DAY, -2 * DAY, -2 * DAY, -30 * 60e3, 1 * DAY, 1 * DAY, 2 * DAY, 7 * DAY, 7 * DAY, 14 * DAY]
    : [3, 3, 3, 3, 10, 10, 10, 11, 17, 17, 24].map((d) => d * DAY);
  for (const s of bracket) {
    const i = s.slot - 1;
    const pair = live ? liveMatchups[s.slot] : resolveMatchups(bracket, {})[s.slot];
    const game: MockGame = {
      key: `cfp-${s.slot}`,
      name: s.name,
      cfpSlot: s.slot,
      pointValue: getSlotPointValue(s.slot),
      gameDate: at(cfpOffsets[i]),
      state: "upcoming",
      home: pair[0],
      away: pair[1],
      ...blank
    };
    if (live && s.slot <= 4) {
      const o = CFP_FINALS[i];
      Object.assign(game, { state: "final", homeScore: o.home, awayScore: o.away, winner: o.winner === "home" ? pair[0] : pair[1] });
    } else if (live && s.slot === 5) {
      Object.assign(game, { state: "in_progress", homeScore: 7, awayScore: 3 });
    }
    games.push(game);
  }

  // Picks: always the live-phase outcomes, so they fit either phase.
  const bowlGame = (n: number) => games[n - 1];
  const bowlWinner = (n: number): string | null => (n <= 3 ? teamNames[12 + 2 * (n - 1) + (BOWL_FINALS[n - 1].winner === "home" ? 0 : 1)] : null);

  const players: MockPlayer[] = [
    ["Mock No Picks", "none"],
    ["Mock Some Picks", "some"],
    ["Mock All Picks", "all"],
    ["Mock Favorite", "all"],
    ["Mock Underdog", "all"],
    ["Mock Coinflip", "all"]
  ].map(([name, picks]) => ({
    name,
    email: `${name.toLowerCase().replace(/ /g, "-")}@${MOCK_EMAIL_DOMAIN}`,
    picks: picks as MockPlayer["picks"]
  }));

  // side: which entrant a player backs, given the slot or bowl number.
  type Side = "home" | "away";
  const sideFor: Record<string, (n: number, isCfp: boolean) => Side> = {
    "Mock Some Picks": () => "home",
    "Mock Favorite": () => "home",
    "Mock Underdog": () => "away",
    "Mock Coinflip": (n) => (n % 2 === 1 ? "away" : "home"),
    "Mock All Picks": () => "home"
  };

  const picks: MockPick[] = [];
  for (const p of players) {
    if (p.picks === "none") continue;
    const side = sideFor[p.name];
    for (let n = 1; n <= 8; n++) {
      const g = bowlGame(n);
      const pickedSide: Side =
        p.name === "Mock All Picks" ? (bowlWinner(n) === g.away ? "away" : "home") : side(n, false);
      const winner = (pickedSide === "home" ? g.home : g.away)!;
      const loser = (pickedSide === "home" ? g.away : g.home)!;
      picks.push({ player: p.name, game: g.key, winner, loser });
    }
    if (p.picks !== "all") continue;
    const mine: Partial<Record<number, string>> = {};
    for (let slot = 1; slot <= 11; slot++) {
      const pair = resolveMatchups(bracket, mine)[slot] as [string, string];
      let idx = side(slot, true) === "home" ? 0 : 1;
      if (p.name === "Mock All Picks" && liveWinners[slot]) idx = pair[0] === liveWinners[slot] ? 0 : 1;
      mine[slot] = pair[idx];
      picks.push({ player: p.name, game: `cfp-${slot}`, winner: pair[idx], loser: pair[1 - idx] });
    }
  }

  const scores = [
    { player: "Mock All Picks", score: 45 },
    { player: "Mock Favorite", score: 52 },
    { player: "Mock Underdog", score: 38 },
    { player: "Mock Coinflip", score: 61 }
  ];

  return { season: MOCK_SEASON, teams, games, players, picks, scores };
}
