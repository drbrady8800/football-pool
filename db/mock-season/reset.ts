// npm run db:reset-mock: removes the 2099 test season from the local database.
import { MOCK_SEASON_LABEL } from "@/config/seasons/mock";
import { describeDatabaseError, refuseUnlessLocal } from "@/db/mock-season/cli";

if (process.argv.length > 2) {
  console.error("Usage: npm run db:reset-mock");
  process.exit(1);
}

async function main(): Promise<void> {
  const url = refuseUnlessLocal();

  const [{ Pool }, { drizzle }, { default: schema }, { removeMockSeason }] = await Promise.all([
    import("pg"),
    import("drizzle-orm/node-postgres"),
    import("@/db/schema"),
    import("@/db/mock-season/write")
  ]);

  const pool = new Pool({ connectionString: url });
  pool.on("error", () => {});
  let code = 0;
  try {
    const db = drizzle(pool, { schema });
    const summary = await db.transaction((tx) => removeMockSeason(tx));
    console.log(`Mock season removed: ${MOCK_SEASON_LABEL}, ${summary.games} games, ${summary.players} players, ${summary.picks} picks.`);
  } catch (error) {
    console.error(describeDatabaseError(error).replace("Couldn't write", "Couldn't remove"));
    code = 1;
  } finally {
    await pool.end().catch(() => {});
  }
  process.exit(code);
}

void main();
