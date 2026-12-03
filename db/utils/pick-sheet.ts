import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidateTag } from "next/cache";

import { getSeasonConfig } from "@/config/seasons";
import db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import scorePredictions from "@/db/schema/scorePredictions";
import teams from "@/db/schema/teams";
import { loadPicksWindow } from "@/db/utils/pick-lock";
import { seasonTag } from "@/db/utils/season-standings";
import { picksWindow, type PicksWindow } from "@/lib/pick-lock";
import {
  planPickSave,
  type ClearedGamePick,
  type PickChoice,
  type PickSaveCode,
  type StoredPick
} from "@/lib/pick-sheet";
import { toIdBracket } from "@/lib/user-bracket";

export type PickSheet = {
  season: number;
  window: PicksWindow;
  picks: StoredPick[];
  score: number | null;
  savedAt: string | null; // latest submittedAt of a site pick
};

export class PickSaveError extends Error {
  code: PickSaveCode;
  gameId: string | null;

  constructor(code: PickSaveCode, gameId: string | null = null) {
    super(code);
    this.name = "PickSaveError";
    this.code = code;
    this.gameId = gameId;
  }
}

export async function loadPickSheet(userId: string, season: number): Promise<PickSheet> {
  const [window, pickRows, scoreRows] = await Promise.all([
    loadPicksWindow(season),
    db
      .select({
        gameId: picks.gameId,
        winningTeamId: picks.winningTeamId,
        losingTeamId: picks.losingTeamId,
        source: picks.source,
        submittedAt: picks.submittedAt
      })
      .from(picks)
      .where(and(eq(picks.userId, userId), eq(picks.season, season))),
    db
      .select({ score: scorePredictions.score })
      .from(scorePredictions)
      .where(and(eq(scorePredictions.userId, userId), eq(scorePredictions.season, season)))
  ]);
  const latest = pickRows.filter((p) => p.source === "site").reduce<Date | null>((m, p) => (m === null || p.submittedAt > m ? p.submittedAt : m), null);
  return {
    season,
    window,
    picks: pickRows.map(({ gameId, winningTeamId, losingTeamId, source }) => ({ gameId, winningTeamId, losingTeamId, source })),
    score: scoreRows[0]?.score ?? null,
    savedAt: latest ? latest.toISOString() : null
  };
}

export async function savePickSheet(
  userId: string,
  season: number,
  body: { choices: PickChoice[]; score?: number }
): Promise<{ sheet: PickSheet; cleared: ClearedGamePick[] }> {
  const cleared = await db.transaction(async (tx) => {
    // one save at a time per player and season: quick taps and two tabs run in order
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`picks:${userId}:${season}`}))`);

    const seasonGames = await tx
      .select({ id: games.id, cfpSlot: games.cfpSlot, homeTeamId: games.homeTeamId, awayTeamId: games.awayTeamId, gameDate: games.gameDate })
      .from(games)
      .where(eq(games.season, season));
    const window = picksWindow(season, seasonGames, new Date());
    if (window.state === "none") throw new PickSaveError("not_open");
    if (window.state === "locked") throw new PickSaveError("locked");

    let planned: ClearedGamePick[] = [];
    if (body.choices.length > 0) {
      const config = getSeasonConfig(season);
      const names = [...new Set((config?.bracket ?? []).flatMap((s) => s.entrants.flatMap((e) => ("team" in e ? [e.team] : []))))];
      const teamRows = names.length ? await tx.select({ id: teams.id, name: teams.name }).from(teams).where(inArray(teams.name, names)) : [];
      const idByName = new Map(teamRows.map((t) => [t.name, t.id]));
      const bracket = config?.bracket && names.every((n) => idByName.has(n)) ? toIdBracket(config.bracket, idByName) : null;
      const stored = await tx
        .select({ gameId: picks.gameId, winningTeamId: picks.winningTeamId, losingTeamId: picks.losingTeamId, source: picks.source })
        .from(picks)
        .where(and(eq(picks.userId, userId), eq(picks.season, season)));

      const result = planPickSave({ bracket, games: seasonGames, stored, choices: body.choices });
      if (!result.ok) throw new PickSaveError(result.code, result.gameId);
      const { plan } = result;
      const now = new Date();
      for (const u of plan.upserts) {
        await tx
          .insert(picks)
          .values({ userId, gameId: u.gameId, winningTeamId: u.winningTeamId, losingTeamId: u.losingTeamId, source: "site", submittedAt: now, season })
          .onConflictDoUpdate({
            target: [picks.userId, picks.gameId],
            set: { winningTeamId: u.winningTeamId, losingTeamId: u.losingTeamId, source: "site", submittedAt: now, season }
          });
      }
      if (plan.deletes.length > 0) {
        await tx.delete(picks).where(and(eq(picks.userId, userId), inArray(picks.gameId, plan.deletes)));
      }
      planned = plan.cleared;
    }

    if (body.score !== undefined) {
      await tx
        .insert(scorePredictions)
        .values({ userId, season, score: body.score, source: "site" })
        .onConflictDoUpdate({ target: [scorePredictions.userId, scorePredictions.season], set: { score: body.score, source: "site" } });
    }
    return planned;
  });
  revalidateTag(seasonTag(season), { expire: 0 });
  return { sheet: await loadPickSheet(userId, season), cleared };
}
