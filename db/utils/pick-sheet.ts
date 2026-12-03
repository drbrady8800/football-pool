import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidateTag } from "next/cache";

import db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import pickSubmissions from "@/db/schema/pickSubmissions";
import scorePredictions from "@/db/schema/scorePredictions";
import { loadSeasonBracket } from "@/db/utils/season-bracket";
import { loadPicksWindow } from "@/db/utils/pick-lock";
import { seasonTag } from "@/db/utils/season-standings";
import { picksWindow, type PicksWindow } from "@/lib/pick-lock";
import {
  planPickSave,
  sheetCompleteness,
  type SheetMissing,
  type ClearedGamePick,
  type PickChoice,
  type PickSaveCode,
  type StoredPick
} from "@/lib/pick-sheet";

export type PickSheet = {
  season: number;
  window: PicksWindow;
  picks: StoredPick[];
  score: number | null;
  savedAt: string | null; // latest submittedAt of a site pick
  submitted: boolean; // final: the sheet is entered and can no longer change
  submittedAt: string | null;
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

export class PickSubmitError extends Error {
  code: "not_open" | "locked" | "already_submitted" | "incomplete";
  missing: SheetMissing | null;

  constructor(code: PickSubmitError["code"], missing: SheetMissing | null = null) {
    super(code);
    this.name = "PickSubmitError";
    this.code = code;
    this.missing = missing;
  }
}

// The owner's own sheet, draft or submitted. Nobody else's sheet is read through here.
export async function loadPickSheet(userId: string, season: number): Promise<PickSheet> {
  const [window, pickRows, scoreRows, submissionRows] = await Promise.all([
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
      .where(and(eq(scorePredictions.userId, userId), eq(scorePredictions.season, season))),
    db
      .select({ submittedAt: pickSubmissions.submittedAt })
      .from(pickSubmissions)
      .where(and(eq(pickSubmissions.userId, userId), eq(pickSubmissions.season, season)))
  ]);
  const latest = pickRows.filter((p) => p.source === "site").reduce<Date | null>((m, p) => (m === null || p.submittedAt > m ? p.submittedAt : m), null);
  return {
    season,
    window,
    picks: pickRows.map(({ gameId, winningTeamId, losingTeamId, source }) => ({ gameId, winningTeamId, losingTeamId, source })),
    score: scoreRows[0]?.score ?? null,
    savedAt: latest ? latest.toISOString() : null,
    submitted: submissionRows.length > 0,
    submittedAt: submissionRows[0] ? submissionRows[0].submittedAt.toISOString() : null
  };
}

export async function savePickSheet(
  userId: string,
  season: number,
  body: { choices: PickChoice[]; score?: number }
): Promise<{ sheet: PickSheet; cleared: ClearedGamePick[] }> {
  const loaded = body.choices.length > 0 ? await loadSeasonBracket(season) : { bracket: null };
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
    const [already] = await tx
      .select({ id: pickSubmissions.id })
      .from(pickSubmissions)
      .where(and(eq(pickSubmissions.userId, userId), eq(pickSubmissions.season, season)));
    if (already) throw new PickSaveError("already_submitted");

    let planned: ClearedGamePick[] = [];
    if (body.choices.length > 0) {
      const bracket = loaded.bracket ? loaded.bracket.slots : null;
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
          .values({ userId, gameId: u.gameId, winningTeamId: u.winningTeamId, losingTeamId: u.losingTeamId, source: u.source ?? "site", submittedAt: now, season })
          .onConflictDoUpdate({
            target: [picks.userId, picks.gameId],
            set: { winningTeamId: u.winningTeamId, losingTeamId: u.losingTeamId, source: u.source ?? "site", submittedAt: now, season }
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

// Submits the saved draft for good. Same lock as saves, so a save racing the submit runs before it
// (and is checked) or after it (and is refused as already submitted).
export async function submitPickSheet(userId: string, season: number): Promise<PickSheet> {
  const loaded = await loadSeasonBracket(season);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`picks:${userId}:${season}`}))`);
    const seasonGames = await tx
      .select({ id: games.id, cfpSlot: games.cfpSlot, homeTeamId: games.homeTeamId, awayTeamId: games.awayTeamId, gameDate: games.gameDate })
      .from(games)
      .where(eq(games.season, season));
    const window = picksWindow(season, seasonGames, new Date());
    if (window.state === "none") throw new PickSubmitError("not_open");
    if (window.state === "locked") throw new PickSubmitError("locked");
    const [already] = await tx
      .select({ id: pickSubmissions.id })
      .from(pickSubmissions)
      .where(and(eq(pickSubmissions.userId, userId), eq(pickSubmissions.season, season)));
    if (already) throw new PickSubmitError("already_submitted");
    const stored = await tx
      .select({ gameId: picks.gameId, winningTeamId: picks.winningTeamId })
      .from(picks)
      .where(and(eq(picks.userId, userId), eq(picks.season, season)));
    const [score] = await tx
      .select({ score: scorePredictions.score })
      .from(scorePredictions)
      .where(and(eq(scorePredictions.userId, userId), eq(scorePredictions.season, season)));
    const check = sheetCompleteness({ bracket: loaded.bracket ? loaded.bracket.slots : null, games: seasonGames, picks: stored, score: score?.score ?? null });
    if (!check.complete) throw new PickSubmitError("incomplete", check.missing);
    await tx.insert(pickSubmissions).values({ userId, season, source: "site" });
  });
  revalidateTag(seasonTag(season), { expire: 0 });
  return loadPickSheet(userId, season);
}
