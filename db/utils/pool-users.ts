import "server-only";

import { and, eq, isNotNull, isNull, max, sql } from "drizzle-orm";

import db from "@/db/db";
import picks from "@/db/schema/picks";
import pickSubmissions from "@/db/schema/pickSubmissions";
import scorePredictions from "@/db/schema/scorePredictions";
import type { SheetStatus } from "@/db/utils/submissions";
import users from "@/db/schema/users";
import type { PlayerRow, PoolUser } from "@/lib/access";
import { visibleUsers } from "@/db/utils/visibility";
import { normalizePlayerName } from "@/lib/players";

export type LinkValues = { clerkUserId: string; email: string | null; emailVerified?: boolean; isAdmin: boolean; easyMode?: boolean };
export type ClaimResult = "ok" | "already_linked" | "taken" | "name_taken" | "email_taken";
export type AdminPlayer = {
  id: string;
  name: string;
  email: string | null;
  emailVerified: boolean;
  isAdmin: boolean;
  isHidden?: boolean; // only ever true for a viewer allowed to see hidden players
  linked: boolean;
  lastSeason: number | null;
  sheetStatus: SheetStatus; // for the season asked: submitted, a draft, or nothing saved
};

const poolUserColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  emailVerified: users.emailVerified,
  isAdmin: users.isAdmin,
  clerkUserId: users.clerkUserId
};

// Each player's latest season with a submitted sheet, joined onto users.
function lastSeasons() {
  return db
    .select({ userId: pickSubmissions.userId, lastSeason: max(pickSubmissions.season).as("last_season") })
    .from(pickSubmissions)
    .groupBy(pickSubmissions.userId)
    .as("last_seasons");
}

// Callers pass primaryEmail(...) output; an empty string is no address.
function linkColumns(values: LinkValues) {
  const email = values.email === "" ? null : values.email;
  return {
    clerkUserId: values.clerkUserId,
    email,
    emailVerified: email !== null && values.emailVerified === true,
    isAdmin: values.isAdmin,
    // Only a "yes" is written; a claim never switches an account's setting off.
    ...(values.easyMode ? { easyMode: true } : {})
  };
}

// Drizzle wraps the pg error in error.cause, so walk the chain. Returns the
// claim code for a unique violation on a link column or the name index, or
// null to rethrow.
export function uniqueViolationResult(error: unknown): ClaimResult | null {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    const { code, constraint, cause } = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (code === "23505") {
      if (constraint === "users_clerk_user_id_unique") return "already_linked";
      if (constraint === "users_email_unique") return "email_taken";
      if (constraint === "users_name_lower_uidx") return "name_taken";
      return null;
    }
    current = cause;
  }
  return null;
}

function mapUniqueViolation(error: unknown): ClaimResult {
  const result = uniqueViolationResult(error);
  if (result === null) throw error;
  return result;
}

export async function findPoolUserByClerkId(clerkUserId: string): Promise<PoolUser | undefined> {
  const rows = await db.select({ ...poolUserColumns, easyMode: users.easyMode }).from(users).where(eq(users.clerkUserId, clerkUserId)).limit(1);
  return rows[0];
}

// Every player with their isHidden flag, for claiming only: claimablePlayers and decideClaim drop hidden ones
// (a hidden name still counts as taken, since names are unique). Never send these rows to a client.
export async function listPlayerRows(): Promise<PlayerRow[]> {
  const seasons = lastSeasons();
  return db
    .select({ id: users.id, name: users.name, clerkUserId: users.clerkUserId, lastSeason: seasons.lastSeason, isHidden: users.isHidden })
    .from(users)
    .leftJoin(seasons, eq(seasons.userId, users.id));
}

// A claim that matched no row: if the row already belongs to the caller (a
// double click, a second tab) that is success-shaped; otherwise someone else has it.
export function unmatchedClaimResult(ownerClerkUserId: string | null | undefined, callerClerkUserId: string): ClaimResult {
  return ownerClerkUserId === callerClerkUserId ? "already_linked" : "taken";
}

// One statement: only an unlinked row can be claimed, and email and is_admin
// are always overwritten so nothing is inherited from an earlier owner.
export async function claimPlayer(playerId: string, values: LinkValues): Promise<ClaimResult> {
  try {
    const rows = await db
      .update(users)
      .set(linkColumns(values))
      .where(and(eq(users.id, playerId), isNull(users.clerkUserId), eq(users.isHidden, false)))
      .returning({ id: users.id });
    if (rows.length === 1) return "ok";
    const [current] = await db
      .select({ clerkUserId: users.clerkUserId })
      .from(users)
      .where(eq(users.id, playerId))
      .limit(1);
    return unmatchedClaimResult(current?.clerkUserId, values.clerkUserId);
  } catch (error) {
    return mapUniqueViolation(error);
  }
}

// users_name_lower_uidx makes names unique ignoring case and outer spaces; the
// lookup returns name_taken without a failed insert, and the advisory lock
// serialises creators so the name check and insert cannot interleave.
export async function createPlayer(name: string, values: LinkValues): Promise<ClaimResult> {
  const normalized = normalizePlayerName(name);
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('create-player'))`);
      const clash = await tx
        .select({ id: users.id })
        .from(users)
        .where(sql`lower(btrim(${users.name})) = lower(${normalized}::text)`)
        .limit(1);
      if (clash.length > 0) return "name_taken";
      await tx.insert(users).values({ name: normalized, ...linkColumns(values) });
      return "ok";
    });
  } catch (error) {
    return mapUniqueViolation(error);
  }
}

// Only promotes the row as it was read: if it was unlinked or its email changed
// since, nothing happens.
export async function promoteToAdmin(user: PoolUser): Promise<void> {
  await db
    .update(users)
    .set({ isAdmin: true })
    .where(
      and(
        eq(users.id, user.id),
        sql`${users.clerkUserId} is not distinct from ${user.clerkUserId}`,
        sql`${users.email} is not distinct from ${user.email}`,
        eq(users.emailVerified, true)
      )
    );
}

export async function setEasyMode(userId: string, on: boolean): Promise<void> {
  await db.update(users).set({ easyMode: on }).where(eq(users.id, userId));
}

// The only read that returns email and admin status: admin pages only.
export async function listAdminPlayers(season: number, canSeeHidden: boolean): Promise<AdminPlayer[]> {
  const seasons = lastSeasons();
  const statuses = new Map<string, SheetStatus>();
  const [subs, drafts, drafts2] = await Promise.all([
    db.select({ id: pickSubmissions.userId }).from(pickSubmissions).where(eq(pickSubmissions.season, season)),
    db.selectDistinct({ id: picks.userId }).from(picks).where(eq(picks.season, season)),
    db.select({ id: scorePredictions.userId }).from(scorePredictions).where(eq(scorePredictions.season, season))
  ]);
  for (const r of [...drafts, ...drafts2]) statuses.set(r.id, "draft");
  for (const r of subs) statuses.set(r.id, "submitted");
  const rows = await db
    .select({ ...poolUserColumns, isHidden: users.isHidden, lastSeason: seasons.lastSeason })
    .from(users)
    .leftJoin(seasons, eq(seasons.userId, users.id))
    .where(visibleUsers(canSeeHidden))
    .orderBy(sql`lower(trim(${users.name}))`, users.id);
  return rows.map(({ clerkUserId, isHidden, ...row }) => ({ ...row, ...(isHidden ? { isHidden: true } : {}), linked: clerkUserId !== null, sheetStatus: statuses.get(row.id) ?? "none" }));
}

// Signed-up players whose row has no email (hidden players are skipped entirely): the ones the admin backfill looks up in Clerk.
export async function listLinkedPlayersMissingEmail(): Promise<{ id: string; clerkUserId: string }[]> {
  const rows = await db
    .select({ id: users.id, clerkUserId: users.clerkUserId })
    .from(users)
    .where(and(isNull(users.email), isNotNull(users.clerkUserId), eq(users.isHidden, false)));
  return rows.flatMap((r) => (r.clerkUserId === null ? [] : [{ id: r.id, clerkUserId: r.clerkUserId }]));
}

// Fills in an empty email only: never overwrites one. "email_taken" when another player has that address.
export async function backfillPlayerEmail(id: string, email: string, verified: boolean): Promise<"ok" | "skipped" | "email_taken"> {
  try {
    const rows = await db
      .update(users)
      .set({ email, emailVerified: verified })
      .where(and(eq(users.id, id), isNull(users.email)))
      .returning({ id: users.id });
    return rows.length === 1 ? "ok" : "skipped";
  } catch (error) {
    const result = uniqueViolationResult(error);
    if (result === "email_taken") return result;
    throw error;
  }
}

// Frees the row for a new claimant: no account, no address, not an admin, default text size.
export async function unlinkPlayer(id: string, canSeeHidden: boolean): Promise<boolean> {
  const rows = await db
    .update(users)
    .set({ clerkUserId: null, email: null, emailVerified: false, isAdmin: false, easyMode: false })
    .where(and(eq(users.id, id), visibleUsers(canSeeHidden)))
    .returning({ id: users.id });
  return rows.length === 1;
}
