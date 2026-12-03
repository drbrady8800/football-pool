// Writes and removes the mock seasons (2099, and the live 2098) inside the caller's transaction.
// Only imported by the seed and reset scripts, never by app/.
import { and, eq, inArray, like, notInArray, or, sql } from "drizzle-orm";

import type db from "@/db/db";
import games from "@/db/schema/games";
import picks from "@/db/schema/picks";
import pickSubmissions from "@/db/schema/pickSubmissions";
import scorePredictions from "@/db/schema/scorePredictions";
import teams from "@/db/schema/teams";
import users from "@/db/schema/users";
import { scoreSeasonPicks } from "@/db/utils/score-season-picks";
import { LIVE_MOCK_SEASON, MOCK_CONFERENCE, MOCK_EMAIL_DOMAIN, MOCK_SEASONS, mockSeasonConfig } from "@/config/seasons/mock";
import { playerNameKey } from "@/lib/players";
import type { MockSeason } from "@/db/mock-season/build";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type MockSummary = { teams: number; games: number; players: number; picks: number; scores: number };

// The message is shown to the person as is.
export class MockSeedError extends Error {}

const EMAIL_SUFFIX = `%@${MOCK_EMAIL_DOMAIN}`;
const PLACEHOLDER_LOGO = "/placeholder-logo.svg";

// A claim overwrites users.email, so a mock player is recognised by name plus
// either the mock email or "linked to an account and no picks outside the mock seasons".
async function findMockUsers(tx: Tx, names: string[]): Promise<Map<string, { id: string; name: string }>> {
  const keys = names.map(playerNameKey);
  const rows = await tx
    .select({ id: users.id, name: users.name, email: users.email, clerkUserId: users.clerkUserId })
    .from(users)
    .where(inArray(sql`lower(btrim(${users.name}))`, keys));
  const found = new Map<string, { id: string; name: string }>();
  for (const row of rows) {
    let mock = row.email?.endsWith(`@${MOCK_EMAIL_DOMAIN}`) ?? false;
    if (!mock && row.clerkUserId) {
      const [otherPicks] = await tx.select({ id: picks.id }).from(picks).where(and(eq(picks.userId, row.id), notInArray(picks.season, [...MOCK_SEASONS]))).limit(1);
      const [otherScores] = await tx.select({ id: scorePredictions.id }).from(scorePredictions).where(and(eq(scorePredictions.userId, row.id), notInArray(scorePredictions.season, [...MOCK_SEASONS]))).limit(1);
      mock = !otherPicks && !otherScores;
    }
    if (mock) found.set(playerNameKey(row.name), row);
  }
  return found;
}

// seasons: the mock seasons whose rows go. userIds: mock users whose picks go in every season (reset only).
async function deleteSeasonRows(tx: Tx, userIds: string[], seasons: number[]): Promise<{ picks: number; scores: number; games: number }> {
  const pickRows = await tx
    .delete(picks)
    .where(userIds.length ? or(inArray(picks.season, seasons), inArray(picks.userId, userIds)) : inArray(picks.season, seasons))
    .returning({ id: picks.id });
  const scoreRows = await tx
    .delete(scorePredictions)
    .where(userIds.length ? or(inArray(scorePredictions.season, seasons), inArray(scorePredictions.userId, userIds)) : inArray(scorePredictions.season, seasons))
    .returning({ id: scorePredictions.id });
  await tx
    .delete(pickSubmissions)
    .where(userIds.length ? or(inArray(pickSubmissions.season, seasons), inArray(pickSubmissions.userId, userIds)) : inArray(pickSubmissions.season, seasons));
  const gameRows = await tx.delete(games).where(inArray(games.season, seasons)).returning({ id: games.id });
  return { picks: pickRows.length, scores: scoreRows.length, games: gameRows.length };
}

function isNameCollision(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    const { code, constraint, cause } = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (code === "23505") return constraint === "users_name_lower_uidx";
    current = cause;
  }
  return false;
}

export async function writeMockSeason(tx: Tx, data: MockSeason): Promise<MockSummary> {
  // 1. Clear this season only (mock users and teams stay, so a claim stays; the other mock season is untouched).
  await deleteSeasonRows(tx, [], [data.season]);

  // 2. Teams.
  const teamIds = new Map<string, string>();
  for (const team of data.teams) {
    const sameName = await tx.select({ id: teams.id, conference: teams.conference }).from(teams).where(eq(teams.name, team.name));
    if (sameName.some((t) => t.conference !== MOCK_CONFERENCE)) {
      throw new MockSeedError(`A real team is named ${team.name}. Rename it in config/seasons/mock.ts.`);
    }
    const existing = sameName[0];
    const values = {
      abbreviation: team.abbreviation,
      mascot: team.mascot,
      primaryColor: team.primaryColor,
      secondaryColor: team.secondaryColor
    };
    if (existing) {
      await tx.update(teams).set(values).where(eq(teams.id, existing.id));
      teamIds.set(team.name, existing.id);
    } else {
      const [row] = await tx
        .insert(teams)
        .values({ name: team.name, ...values, conference: MOCK_CONFERENCE, division: "Mock", logoUrl: PLACEHOLDER_LOGO, location: {} })
        .returning({ id: teams.id });
      teamIds.set(team.name, row.id);
    }
  }

  // 3. Users: reuse a recognised mock row (never touching its email or claim).
  const existingUsers = await findMockUsers(tx, data.players.map((p) => p.name));
  const userIds = new Map<string, string>();
  for (const player of data.players) {
    const found = existingUsers.get(playerNameKey(player.name));
    if (found) {
      userIds.set(player.name, found.id);
      continue;
    }
    try {
      const [row] = await tx.insert(users).values({ name: player.name, email: player.email }).onConflictDoNothing({ target: users.email }).returning({ id: users.id });
      if (row) {
        userIds.set(player.name, row.id);
        continue;
      }
    } catch (error) {
      if (isNameCollision(error)) throw new MockSeedError(`A real player is named ${player.name}. Rename them or the mock player first.`);
      throw error;
    }
    // The email is taken by another row: that row is not a mock player we can use.
    throw new MockSeedError(`A real player is named ${player.name}. Rename them or the mock player first.`);
  }

  // 4. Games, picks, score predictions.
  const teamId = (name: string | null) => (name === null ? null : teamIds.get(name) ?? null);
  const gameIds = new Map<string, string>();
  const gameRows = await tx
    .insert(games)
    .values(
      data.games.map((g) => ({
        name: g.name,
        homeTeamId: teamId(g.home),
        awayTeamId: teamId(g.away),
        gameDate: g.gameDate,
        winningTeamId: teamId(g.winner),
        homeTeamScore: g.homeScore,
        awayTeamScore: g.awayScore,
        isComplete: g.state === "final",
        season: data.season,
        cfpSlot: g.cfpSlot,
        pointValue: g.pointValue,
        liveStatus: g.state === "final" ? ("completed" as const) : g.state === "in_progress" ? ("in_progress" as const) : ("scheduled" as const),
        period: g.state === "in_progress" ? 2 : null,
        clock: g.state === "in_progress" ? "7:42" : null
      }))
    )
    .returning({ id: games.id, name: games.name, cfpSlot: games.cfpSlot });
  // Match by order: insert ... returning keeps the values order.
  data.games.forEach((g, i) => gameIds.set(g.key, gameRows[i].id));

  // Full sheets are submitted; a player with some picks stays a draft (a player who is not entered).
  const draftPlayers = new Set(data.players.filter((p) => p.picks === "some").map((p) => p.name));
  if (data.picks.length) {
    await tx.insert(picks).values(
      data.picks.map((p) => ({
        userId: userIds.get(p.player)!,
        gameId: gameIds.get(p.game)!,
        winningTeamId: teamIds.get(p.winner)!,
        losingTeamId: teamIds.get(p.loser)!,
        pointsEarned: null,
        season: data.season,
        source: draftPlayers.has(p.player) ? ("site" as const) : ("csv" as const)
      }))
    );
  }
  if (data.scores.length) {
    await tx.insert(scorePredictions).values(
      data.scores.map((s) => ({ userId: userIds.get(s.player)!, season: data.season, score: s.score, source: draftPlayers.has(s.player) ? ("site" as const) : ("csv" as const) }))
    );
  }
  const submitters = data.players.filter((p) => p.picks === "all");
  if (submitters.length) {
    await tx.insert(pickSubmissions).values(submitters.map((p) => ({ userId: userIds.get(p.name)!, season: data.season, source: "csv" as const })));
  }

  // 5. Points for the finished games.
  await scoreSeasonPicks(tx, data.season, { onlyUnscored: false });

  return { teams: data.teams.length, games: data.games.length, players: data.players.length, picks: data.picks.length, scores: data.scores.length };
}

// Only the live season: its games, picks, scores and submissions. Mock users, teams and 2099 stay.
export async function removeLiveMockSeason(tx: Tx): Promise<MockSummary> {
  const removed = await deleteSeasonRows(tx, [], [LIVE_MOCK_SEASON]);
  return { teams: 0, games: removed.games, players: 0, picks: removed.picks, scores: removed.scores };
}

export async function removeMockSeason(tx: Tx): Promise<MockSummary> {
  const mockUsers = await findMockUsers(tx, ["Mock No Picks", "Mock Some Picks", "Mock All Picks", "Mock Favorite", "Mock Underdog", "Mock Coinflip"]);
  // Also any other email-marked mock user.
  const marked = await tx.select({ id: users.id }).from(users).where(like(users.email, EMAIL_SUFFIX));
  const userIds = [...new Set([...[...mockUsers.values()].map((u) => u.id), ...marked.map((u) => u.id)])];

  const removed = await deleteSeasonRows(tx, userIds, [...MOCK_SEASONS]);
  const userRows = userIds.length ? await tx.delete(users).where(inArray(users.id, userIds)).returning({ id: users.id }) : [];

  const teamRows = await tx
    .delete(teams)
    .where(
      and(
        eq(teams.conference, MOCK_CONFERENCE),
        inArray(teams.name, mockSeasonConfig.teams),
        sql`not exists (select 1 from games g where g.home_team_id = ${teams.id} or g.away_team_id = ${teams.id} or g.winning_team_id = ${teams.id})`,
        sql`not exists (select 1 from picks p where p.winning_team_id = ${teams.id} or p.losing_team_id = ${teams.id})`
      )
    )
    .returning({ id: teams.id });

  return { teams: teamRows.length, games: removed.games, players: userRows.length, picks: removed.picks, scores: removed.scores };
}
