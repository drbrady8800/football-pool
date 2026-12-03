import { unstable_cache } from "next/cache";
import { NextRequest } from "next/server";
import { and, eq, inArray } from "drizzle-orm";

import db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import teams from "@/db/schema/teams";
import { isSubmitted } from "@/db/utils/submissions";
import { seasonTag } from "@/db/utils/season-standings";
import { loadSeasonScoringData } from "@/db/utils/load-season";
import { hideUntilLock } from "@/lib/pick-lock";
import { parseSeasonParam } from "@/lib/server/season-param";
import { withPublic } from "@/lib/server/viewer";
import { type SeasonPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

async function loadSeasonPayload(season: number): Promise<Omit<SeasonPayload, "locked" | "lockAt">> {
  const data = await loadSeasonScoringData(season);
  const losers = await db
    .select({ userId: picks.userId, gameId: picks.gameId, losingTeamId: picks.losingTeamId })
    .from(picks)
    .innerJoin(games, eq(picks.gameId, games.id))
    .where(and(eq(games.season, season), isSubmitted(picks.userId, season)));
  const losingByPick = new Map(losers.map((l) => [`${l.userId}:${l.gameId}`, l.losingTeamId]));
  const seasonPicks = data.picks.map((p) => ({ ...p, losingTeamId: losingByPick.get(`${p.userId}:${p.gameId}`) ?? "" }));

  const teamIds = new Set<string>();
  for (const g of data.games) {
    if (g.homeTeamId) teamIds.add(g.homeTeamId);
    if (g.awayTeamId) teamIds.add(g.awayTeamId);
  }
  for (const p of seasonPicks) {
    teamIds.add(p.winningTeamId);
    if (p.losingTeamId) teamIds.add(p.losingTeamId);
  }
  for (const s of data.bracket ?? []) for (const e of s.entrants) if ("team" in e) teamIds.add(e.team);
  const teamRows = teamIds.size
    ? await db
        .select({ id: teams.id, name: teams.name, abbreviation: teams.abbreviation, logoUrl: teams.logoUrl, primaryColor: teams.primaryColor })
        .from(teams)
        .where(inArray(teams.id, [...teamIds]))
    : [];

  const pickers = new Set(seasonPicks.map((p) => p.userId));
  return { ...data, season, users: data.users.filter((u) => pickers.has(u.id)), picks: seasonPicks, teams: teamRows };
}

const getCachedPayload = (season: number) =>
  unstable_cache(() => loadSeasonPayload(season), ["season-scoring", String(season)], {
    tags: [seasonTag(season)],
    revalidate: 300
  })();

export const GET = withPublic(async (request: NextRequest) => {
  const parsed = parseSeasonParam(request.nextUrl.searchParams.get("year"));
  if (!parsed.ok) return parsed.response;
  try {
    const payload = await getCachedPayload(parsed.season);
    const { locked, lockAt, data } = hideUntilLock(payload, new Date());
    return Response.json({ ...data, locked, lockAt } satisfies SeasonPayload);
  } catch (error) {
    console.error("Error loading season scoring:", error);
    return Response.json({ error: "Couldn't load the season. Reload the page to try again." }, { status: 500 });
  }
});
