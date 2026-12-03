import { eq, inArray } from "drizzle-orm";

import { getSeasonConfig } from "@/config/seasons";
import db from "@/db/db";
import games from "@/db/schema/games";
import teams from "@/db/schema/teams";
import { buildSeasonBracket } from "@/lib/season-bracket";

export async function loadSeasonBracket(season: number) {
  const config = getSeasonConfig(season);
  const names = [...new Set((config?.bracket ?? []).flatMap((s) => s.entrants.flatMap((e) => ("team" in e ? [e.team] : []))))];
  const [gameRows, teamRows] = await Promise.all([
    db.query.games.findMany({ where: eq(games.season, season), with: { homeTeam: true, awayTeam: true } }),
    names.length ? db.select().from(teams).where(inArray(teams.name, names)) : Promise.resolve([])
  ]);
  return buildSeasonBracket({ config, games: gameRows, teams: teamRows });
}
