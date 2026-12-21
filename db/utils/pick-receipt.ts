import { and, asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import pickSubmissions from "@/db/schema/pickSubmissions";
import scorePredictions from "@/db/schema/scorePredictions";
import teams from "@/db/schema/teams";
import users from "@/db/schema/users";
import { CHAMPIONSHIP_SLOT, getRound, type CfpRound } from "@/lib/cfp";
import { buildPickReceipt, type ReceiptBowl, type ReceiptPick, type ReceiptRound } from "@/lib/email/receipt";
import { sendEmail } from "@/lib/server/email/send";
import { getSeasonConfig } from "@/config/seasons";

export type ReceiptOutcome = "sent" | "logged" | "no_email" | "not_submitted" | "already_sent" | "failed";

const ROUND_ORDER: CfpRound[] = ["first", "quarterfinal", "semifinal", "championship"];

// Emails the player a receipt of their submitted sheet, read back from the database. Never throws.
// Automatic sends (after a site submit) skip CSV sheets and sheets that already have a receipt; force (admin) does not.
export async function sendPickReceipt(userId: string, season: number, opts: { force?: boolean } = {}): Promise<ReceiptOutcome> {
  try {
    const [row] = await db
      .select({
        submissionId: pickSubmissions.id,
        submittedAt: pickSubmissions.submittedAt,
        source: pickSubmissions.source,
        receiptSentAt: pickSubmissions.receiptSentAt,
        name: users.name,
        email: users.email,
        isHidden: users.isHidden
      })
      .from(pickSubmissions)
      .innerJoin(users, eq(users.id, pickSubmissions.userId))
      .where(and(eq(pickSubmissions.userId, userId), eq(pickSubmissions.season, season)));
    if (!row) return "not_submitted";
    // Hidden players are never emailed, by any path (site submit, admin resend, backfill).
    if (row.isHidden) return "not_submitted";
    if (row.source === "csv" && !opts.force) return "not_submitted";
    if (row.receiptSentAt && !opts.force) return "already_sent";
    if (!row.email) {
      console.info(`Pick receipt skipped: player ${userId} has no email (season ${season}).`);
      return "no_email";
    }

    const winner = alias(teams, "winner");
    const loser = alias(teams, "loser");
    const [sheet, [score]] = await Promise.all([
      db
        .select({
          kickoff: games.gameDate,
          name: games.name,
          cfpSlot: games.cfpSlot,
          pick: { name: winner.name, abbreviation: winner.abbreviation, logo: winner.logoUrl },
          opponent: { name: loser.name, abbreviation: loser.abbreviation, logo: loser.logoUrl }
        })
        .from(picks)
        .innerJoin(games, eq(games.id, picks.gameId))
        .innerJoin(winner, eq(winner.id, picks.winningTeamId))
        .innerJoin(loser, eq(loser.id, picks.losingTeamId))
        .where(and(eq(picks.userId, userId), eq(picks.season, season)))
        .orderBy(asc(games.cfpSlot), asc(games.gameDate)),
      db
        .select({ score: scorePredictions.score })
        .from(scorePredictions)
        .where(and(eq(scorePredictions.userId, userId), eq(scorePredictions.season, season)))
    ]);

    const bowls: ReceiptBowl[] = sheet
      .filter((p) => p.cfpSlot === null)
      .map((p) => ({ kickoff: p.kickoff, name: p.name, pick: p.pick, opponent: p.opponent }));
    // The champion carries its CFP seed (from the season config) for its seed sticker.
    const seeds = getSeasonConfig(season)?.seeds ?? {};
    const playoff = sheet.filter((p) => p.cfpSlot !== null);
    const rounds: ReceiptRound[] = ROUND_ORDER.map((round) => ({
      round,
      picks: playoff.filter((p) => getRound(p.cfpSlot!) === round).map((p): ReceiptPick => ({ pick: p.pick, opponent: p.opponent }))
    })).filter((r) => r.picks.length > 0);
    const title = playoff.find((p) => p.cfpSlot === CHAMPIONSHIP_SLOT);
    const champion: ReceiptPick | null = title ? { pick: { ...title.pick, seed: seeds[title.pick.name] ?? null }, opponent: title.opponent } : null;

    const receipt = buildPickReceipt({
      playerName: row.name.trim(),
      season,
      submittedAt: row.submittedAt,
      bowls,
      rounds,
      champion,
      tiebreaker: score?.score ?? null,
      fromCsv: row.source === "csv"
    });
    const result = await sendEmail({ to: row.email, ...receipt });
    if (!result.ok) {
      console.error(`Pick receipt failed for player ${userId} (season ${season}): ${result.error}`);
      return "failed";
    }
    if (result.provider === "log") return "logged";
    // The email is already out: a failed stamp is logged, not reported as a failed send (that would invite a duplicate).
    try {
      await db.update(pickSubmissions).set({ receiptSentAt: new Date() }).where(eq(pickSubmissions.id, row.submissionId));
    } catch (error) {
      console.error(`Pick receipt sent but not recorded for player ${userId} (season ${season}):`, error);
    }
    return "sent";
  } catch (error) {
    console.error(`Pick receipt failed for player ${userId} (season ${season}):`, error);
    return "failed";
  }
}
