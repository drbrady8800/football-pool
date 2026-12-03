import "server-only";

async function cfbdGet<T>(path: string): Promise<T> {
  const key = process.env.CFBD_API_KEY;
  if (!key) throw new Error("CFBD_API_KEY is not set");
  const baseUrl = process.env.CFBD_API_URL || "https://api.collegefootballdata.com";
  const response = await fetch(`${baseUrl}${path}`, {
    headers: {
      accept: "application/json",
      Authorization: `Bearer ${key}`
    }
  });
  if (!response.ok) {
    const status = [response.status, response.statusText].filter(Boolean).join(" ");
    throw new Error(`CFBD request failed (${path.split("?")[0]}): ${status}`);
  }
  return response.json() as Promise<T>;
}

export interface GameApiResponse {
  id: number;
  season: number;
  week: number;
  seasonType: string;
  startDate: string;
  startTimeTBD: boolean;
  completed: boolean;
  neutralSite: boolean;
  conferenceGame: boolean;
  attendance: number;
  venueId: number;
  venue: string;
  homeId: number;
  homeTeam: string;
  homeConference: string;
  homeClassification: string;
  homePoints: number | null;
  homeLineScores: number[];
  homePostgameWinProbability: number;
  homePregameElo: number;
  homePostgameElo: number;
  awayId: number;
  awayTeam: string;
  awayConference: string;
  awayPoints: number | null;
  awayLineScores: number[];
  awayPostgameWinProbability: number;
  awayPregameElo: number;
  awayPostgameElo: number;
  excitementIndex: number;
  highlights: string;
  notes: string | null;
}

export interface TeamApiResponse {
  id: number;
  school: string;
  mascot: string;
  abbreviation: string;
  alternateNames: string[];
  classification: string;
  conference: string;
  division: string;
  color: string;
  alternateColor: string;
  logos: string[];
  twitter: string;
  location: {
    venue_id: number;
    name: string;
    city: string;
    state: string;
    zip: string;
    countryCode: string;
    timezone: string;
    latitude: number;
    longitude: number;
    elevation: string;
    capacity: number;
    constructionYear: number;
    grass: boolean;
    dome: boolean;
  };
}

/**
 * Fetch postseason games from the external College Football Data API
 */
export async function fetchPostseasonGames(year: number): Promise<GameApiResponse[]> {
  return cfbdGet<GameApiResponse[]>(`/games?year=${year}&seasonType=postseason&classification=fbs`);
}

/**
 * Fetch teams from the external College Football Data API
 */
export async function fetchTeams(year: number): Promise<TeamApiResponse[]> {
  return cfbdGet<TeamApiResponse[]>(`/teams/fbs?year=${year}`);
}
