import "server-only";

async function cfbdRequest<T>(path: string): Promise<{ data: T; callsRemaining: number | null }> {
  const key = process.env.CFBD_API_KEY;
  if (!key) throw new Error("CFBD_API_KEY is not set");
  const baseUrl = process.env.CFBD_API_URL || "https://api.collegefootballdata.com";
  const where = path.split("?")[0];
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      headers: {
        accept: "application/json",
        Authorization: `Bearer ${key}`
      },
      signal: AbortSignal.timeout(8000)
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw new Error(`CFBD request failed (${where}): ${timedOut ? "timed out" : "network error"}`);
  }
  if (!response.ok) {
    const status = [response.status, response.statusText].filter(Boolean).join(" ");
    throw new Error(`CFBD request failed (${where}): ${status}`);
  }
  const header = response.headers.get("X-CallLimit-Remaining");
  const callsRemaining = header !== null && /^\d+$/.test(header.trim()) ? Number(header.trim()) : null;
  return { data: (await response.json()) as T, callsRemaining };
}

async function cfbdGet<T>(path: string): Promise<T> {
  return (await cfbdRequest<T>(path)).data;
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
export async function fetchPostseasonGamesWithLimit(
  year: number
): Promise<{ games: GameApiResponse[]; callsRemaining: number | null }> {
  const { data, callsRemaining } = await cfbdRequest<GameApiResponse[]>(
    `/games?year=${year}&seasonType=postseason&classification=fbs`
  );
  return { games: data, callsRemaining };
}

export async function fetchPostseasonGames(year: number): Promise<GameApiResponse[]> {
  return (await fetchPostseasonGamesWithLimit(year)).games;
}

/**
 * Fetch teams from the external College Football Data API
 */
export async function fetchTeams(year: number): Promise<TeamApiResponse[]> {
  return cfbdGet<TeamApiResponse[]>(`/teams/fbs?year=${year}`);
}
