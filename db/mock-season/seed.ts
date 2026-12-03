// npm run db:seed-mock [-- --open | --live]: fills the local database with a test season.
// Default and --open: 2099 (Test season). --live: 2098 (Live test season, mid-bowl-season, relative to now).
import { mockSeasonLabel } from "@/config/seasons/mock";
import { describeDatabaseError, refuseUnlessLocal } from "@/db/mock-season/cli";

const args = process.argv.slice(2);
const usage = "Usage: npm run db:seed-mock [-- --open | --live]";
if (args.length > 1 || (args.length === 1 && args[0] !== "--open" && args[0] !== "--live")) {
  console.error(usage);
  process.exit(1);
}
const phase = args[0] === "--open" ? "open" : "live";
const liveSeason = args[0] === "--live";

async function main(): Promise<void> {
  const url = refuseUnlessLocal();

  const [{ Pool }, { drizzle }, { default: schema }, { buildMockSeason }, { buildLiveMockSeason }, { MockSeedError, writeMockSeason }] = await Promise.all([
    import("pg"),
    import("drizzle-orm/node-postgres"),
    import("@/db/schema"),
    import("@/db/mock-season/build"),
    import("@/db/mock-season/build-live"),
    import("@/db/mock-season/write")
  ]);

  const pool = new Pool({ connectionString: url });
  pool.on("error", () => {});
  let code = 0;
  try {
    const db = drizzle(pool, { schema });
    const data = liveSeason ? buildLiveMockSeason(new Date()) : buildMockSeason(new Date(), phase);
    const summary = await db.transaction((tx) => writeMockSeason(tx, data));
    console.log(`Mock season ready: ${mockSeasonLabel(data.season)} (?year=${data.season}), ${summary.games} games, ${summary.players} players, ${summary.picks} picks.`);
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
