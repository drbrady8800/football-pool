// Made-up season for local testing (`npm run db:seed-mock`). Not a real season:
// never add it to `seasonConfigs`.
import type { SeasonConfig } from "@/lib/cfp";

export const MOCK_SEASON = 2099;
export const MOCK_SEASON_LABEL = "Test season";
export const MOCK_CONFERENCE = "Mock";
export const MOCK_EMAIL_DOMAIN = "mock.invalid";

// Second test season, seeded mid-bowl-season (`npm run db:seed-mock -- --live`).
export const LIVE_MOCK_SEASON = 2098;
export const LIVE_MOCK_SEASON_LABEL = "Live test season";
export const MOCK_SEASONS: readonly number[] = [MOCK_SEASON, LIVE_MOCK_SEASON];

export function isMockSeason(season: number): boolean {
  return MOCK_SEASONS.includes(season);
}

export function mockSeasonLabel(season: number): string {
  return season === LIVE_MOCK_SEASON ? LIVE_MOCK_SEASON_LABEL : MOCK_SEASON_LABEL;
}

// Seeds 1-4 (byes), then seeds 5-12 (first round), then 16 bowl teams.
export const mockSeasonConfig: SeasonConfig = {
  season: MOCK_SEASON,
  closed: false,
  teams: [
    "Harbor State", "Red Mesa", "Iron Range", "Cedar Falls Tech",
    "Salt Flats", "Northgate", "Pine Hollow", "Granite Ridge",
    "Copper Valley", "Lakeshore A&M", "Prairie Union", "Blue Fork",
    "Amber Coast", "Thistle Hill", "Stonebridge", "Moss Landing",
    "Delta Bend", "Fox Creek", "Ironwood", "Juniper State",
    "Kestrel Point", "Lantern Bay", "Maple Crossing", "Night Harbor",
    "Oak Terrace", "Quarry Hill", "Raven Peak", "Summit Plains"
  ],
  // Playoff seeds matching the bracket below (seed 1 plays the 8/9 winner, 2 the 7/10, 3 the 6/11, 4 the 5/12).
  seeds: {
    "Harbor State": 1,
    "Red Mesa": 2,
    "Cedar Falls Tech": 3,
    "Iron Range": 4,
    "Salt Flats": 5,
    "Northgate": 6,
    "Pine Hollow": 7,
    "Granite Ridge": 8,
    "Copper Valley": 9,
    "Lakeshore A&M": 10,
    "Prairie Union": 11,
    "Blue Fork": 12
  },
  bracket: [
    { slot: 1, name: "College Football Playoff First Round Game", kickoff: "2099-12-19T18:00:00Z", entrants: [{ team: "Salt Flats" }, { team: "Blue Fork" }] },
    { slot: 2, name: "College Football Playoff First Round Game", kickoff: "2099-12-19T21:30:00Z", entrants: [{ team: "Granite Ridge" }, { team: "Copper Valley" }] },
    { slot: 3, name: "College Football Playoff First Round Game", kickoff: "2099-12-20T18:00:00Z", entrants: [{ team: "Northgate" }, { team: "Prairie Union" }] },
    { slot: 4, name: "College Football Playoff First Round Game", kickoff: "2099-12-20T21:30:00Z", entrants: [{ team: "Pine Hollow" }, { team: "Lakeshore A&M" }] },
    { slot: 5, name: "College Football Playoff Quarterfinal at the Harbor Bowl", kickoff: "2099-12-31T18:00:00Z", entrants: [{ team: "Harbor State" }, { winnerOf: 2 }] },
    { slot: 6, name: "College Football Playoff Quarterfinal at the Mesa Bowl", kickoff: "2099-12-31T21:30:00Z", entrants: [{ team: "Red Mesa" }, { winnerOf: 4 }] },
    { slot: 7, name: "College Football Playoff Quarterfinal at the Range Bowl", kickoff: "2100-01-01T18:00:00Z", entrants: [{ team: "Iron Range" }, { winnerOf: 1 }] },
    { slot: 8, name: "College Football Playoff Quarterfinal at the Falls Bowl", kickoff: "2100-01-01T21:30:00Z", entrants: [{ team: "Cedar Falls Tech" }, { winnerOf: 3 }] },
    { slot: 9, name: "College Football Playoff Semifinal at the Coast Bowl", kickoff: "2100-01-08T20:00:00Z", entrants: [{ winnerOf: 5 }, { winnerOf: 8 }] },
    { slot: 10, name: "College Football Playoff Semifinal at the Summit Bowl", kickoff: "2100-01-09T20:00:00Z", entrants: [{ winnerOf: 6 }, { winnerOf: 7 }] },
    { slot: 11, name: "College Football Playoff National Championship", kickoff: "2100-01-20T00:30:00Z", entrants: [{ winnerOf: 9 }, { winnerOf: 10 }] }
  ]
};

// Same teams and bracket as 2099, under its own year.
export const liveMockSeasonConfig: SeasonConfig = { ...mockSeasonConfig, season: LIVE_MOCK_SEASON };
