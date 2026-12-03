// npm run db:seed-mock [-- --open]: fills the local database with the 2099 test season.
import { MOCK_SEASON_LABEL } from "@/config/seasons/mock";
import { describeDatabaseError, refuseUnlessLocal } from "@/db/mock-season/cli";

const args = process.argv.slice(2);
const usage = "Usage: npm run db:seed-mock [-- --open]";
if (args.length > 1 || (args.length === 1 && args[0] !== "--open")) {
  console.error(usage);
  process.exit(1);
}
const phase = args[0] === "--open" ? "open" : "live";

async function main(): Promise<void> {
  const url = refuseUnlessLocal();

  const [{ Pool }, { drizzle }, { default: schema }, { buildMockSeason }, { MockSeedError, writeMockSeason }] = await Promise.all([
    import("pg"),
    import("drizzle-orm/node-postgres"),
    import("@/db/schema"),
    import("@/db/mock-season/build"),
    import("@/db/mock-season/write")
  ]);

  const pool = new Pool({ connectionString: url });
  pool.on("error", () => {});
  let code = 0;
  try {
    const db = drizzle(pool, { schema });
    const data = buildMockSeason(new Date(), phase);
    const summary = await db.transaction((tx) => writeMockSeason(tx, data));
    console.log(`Mock season ready: ${MOCK_SEASON_LABEL} (?year=${data.season}), ${summary.games} games, ${summary.players} players, ${summary.picks} picks.`);
    console.log("If a page still shows old standings, wait 5 minutes or restart npm run dev.");
  } catch (error) {
    console.error(error instanceof MockSeedError ? error.message : describeDatabaseError(error));
    code = 1;
  } finally {
    await pool.end().catch(() => {});
  }
  process.exit(code);
}

void main();
