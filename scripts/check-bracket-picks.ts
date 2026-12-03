// npm run db:check-brackets: read-only. Every stored CFP pick must fit the player's own bracket
// and name the right loser; every bowl pick's loser is the game's other team.
import { seasonConfigs } from "@/config/seasons";
import { mockSeasonConfig } from "@/config/seasons/mock";
import type { CfpSlot } from "@/lib/cfp";
import { pickedLoser, pruneBracket, toIdBracket, type SlotWinners } from "@/lib/user-bracket";

async function main(): Promise<void> {
  const [{ default: db }, { default: schema }, { eq }] = await Promise.all([
    import("@/db/db"),
    import("@/db/schema"),
    import("drizzle-orm")
  ]);
  const teams = await db.select({ id: schema.teams.id, name: schema.teams.name }).from(schema.teams);
  const idByName = new Map(teams.map((t) => [t.name, t.id]));
  const nameById = new Map(teams.map((t) => [t.id, t.name]));
  const players = new Map((await db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users)).map((u) => [u.id, u.name]));
  let problems = 0;
  const fail = (message: string) => { problems++; console.log(message); };

  for (const config of [...seasonConfigs, mockSeasonConfig]) {
    if (!config.bracket) continue;
    const season = config.season;
    const games = await db.select().from(schema.games).where(eq(schema.games.season, season));
    const picks = await db.select().from(schema.picks).where(eq(schema.picks.season, season));
    const gameById = new Map(games.map((g) => [g.id, g]));
    let bracket;
    try {
      bracket = toIdBracket(config.bracket, idByName);
    } catch (e) {
      fail(`${season}: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    const before = problems;
    const byPlayer = new Map<string, typeof picks>();
    for (const p of picks) byPlayer.set(p.userId, [...(byPlayer.get(p.userId) ?? []), p]);

    for (const [userId, mine] of byPlayer) {
      const who = `${season} ${players.get(userId) ?? userId}`;
      const winners: SlotWinners = {};
      for (const p of mine) {
        const g = gameById.get(p.gameId);
        if (!g) { fail(`${who}: pick for a game that is not in the season`); continue; }
        if (!p.losingTeamId) fail(`${who}: pick on ${g.name} has no losing team`);
        if (p.winningTeamId === p.losingTeamId) fail(`${who}: pick on ${g.name} has the same winner and loser`);
        if (g.cfpSlot !== null) winners[g.cfpSlot as CfpSlot] = p.winningTeamId;
        else if (g.homeTeamId && g.awayTeamId) {
          const other = p.winningTeamId === g.homeTeamId ? g.awayTeamId : p.winningTeamId === g.awayTeamId ? g.homeTeamId : null;
          if (other !== p.losingTeamId) fail(`${who}: bowl pick on ${g.name} does not have the game's other team as loser`);
        }
      }
      const pruned = pruneBracket(bracket, winners);
      for (const r of pruned.removed) fail(`${season} ${players.get(userId) ?? userId}: slot ${r.slot} pick ${nameById.get(r.team) ?? r.team} does not fit their bracket`);
      for (const p of mine) {
        const slot = gameById.get(p.gameId)?.cfpSlot as CfpSlot | null | undefined;
        if (slot === null || slot === undefined || pruned.winners[slot] === undefined) continue;
        const loser = pickedLoser(bracket, pruned.winners, slot);
        if (loser !== p.losingTeamId) fail(`${who}: slot ${slot} pick has the wrong losing team`);
      }
    }
    console.log(`Season ${season}: ${byPlayer.size} players, ${picks.length} picks, ${problems > before ? "see problems above" : "OK"}`);
  }
  process.exit(problems ? 1 : 0);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
