// npm run db:reset-mock [-- --live]: removes the test seasons (2099 and 2098, and the mock players) from the local database.
// --live removes only 2098 and leaves 2099 and the mock players alone.
import { LIVE_MOCK_SEASON_LABEL, MOCK_SEASON_LABEL } from "@/config/seasons/mock";
import { describeDatabaseError, refuseUnlessLocal } from "@/db/mock-season/cli";

const liveOnly = process.argv[2] === "--live";
if (process.argv.length > 3 || (process.argv.length === 3 && !liveOnly)) {
  console.error("Usage: npm run db:reset-mock [-- --live]");
  process.exit(1);
}

async function main(): Promise<void> {
  const url = refuseUnlessLocal();

  const [{ Pool }, { drizzle }, { default: schema }, { removeLiveMockSeason, removeMockSeason }] = await Promise.all([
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
    const summary = await db.transaction((tx) => (liveOnly ? removeLiveMockSeason(tx) : removeMockSeason(tx)));
    console.log(`Mock season removed: ${liveOnly ? LIVE_MOCK_SEASON_LABEL : `${MOCK_SEASON_LABEL} and ${LIVE_MOCK_SEASON_LABEL}`}, ${summary.games} games, ${summary.players} players, ${summary.picks} picks.`);
  } catch (error) {
    console.error(describeDatabaseError(error).replace("Couldn't write", "Couldn't remove"));
    code = 1;
  } finally {
    await pool.end().catch(() => {});
  }
  process.exit(code);
}

void main();
