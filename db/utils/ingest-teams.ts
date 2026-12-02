import { count, eq } from 'drizzle-orm';

import db from '@/db/db';
import teams from '@/db/schema/teams';

import { fetchTeams } from '@/lib/server/cfbd';

interface VenueLocation {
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
}

// One team as returned by the CFBD client
type TeamApiResponse = Awaited<ReturnType<typeof fetchTeams>>[number];

// Function to transform API data to match our schema
function transformTeamData(apiTeam: TeamApiResponse) {
  return {
    name: apiTeam.school,
    abbreviation: apiTeam.abbreviation,
    mascot: apiTeam.mascot || 'Unknown',
    conference: apiTeam.conference || "None",
    division: apiTeam.division || "None",
    primaryColor: apiTeam.color || '#000000',
    secondaryColor: apiTeam.alternateColor || '#FFFFFF',
    logoUrl: apiTeam.logos?.[0] || '',
    location: apiTeam.location,
  };
}

// Main function to process and insert teams
export async function ingestTeams(year: number): Promise<string> {
  // Make sure the table is empty
  const teamsTableCountResult = await db.select({ count: count() }).from(teams);
  if (teamsTableCountResult[0].count > 0) {
    throw new Error('Teams table is not empty. Please truncate the table before ingesting teams.');
  }

  // Fetch teams from the API
  const apiTeams = await fetchTeams(year);

  // Transform and insert teams
  const transformedTeams = apiTeams.map(transformTeamData);

  // Insert all teams
  await db.insert(teams).values(transformedTeams);
  return `Successfully inserted ${transformedTeams.length} teams!`;
}

// Updates teams by name and adds CFBD teams the table does not have yet (a new
// season can bring new FBS teams; ingestTeams only fills an empty table).
export async function updateTeams(year: number): Promise<string> {
  const apiTeams = (await fetchTeams(year)).map(transformTeamData);

  return db.transaction(async (tx) => {
    const existing = new Set((await tx.select({ name: teams.name }).from(teams)).map((t) => t.name));
    const added = new Map(apiTeams.filter((t) => !existing.has(t.name)).map((t) => [t.name, t]));
    let updated = 0;
    for (const team of apiTeams) {
      if (!existing.has(team.name)) continue;
      await tx.update(teams).set(team).where(eq(teams.name, team.name));
      updated++;
    }
    if (added.size > 0) {
      await tx.insert(teams).values([...added.values()]);
    }
    return `${updated} teams updated, ${added.size} added`;
  });
}
