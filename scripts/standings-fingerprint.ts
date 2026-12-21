// npm run db:standings-fingerprint -- 2025 > file: read-only. Prints every player's standings row for a
// season as JSON, so standings before and after a migration can be diffed.
import { computeStandings } from "@/lib/scoring";

async function main(): Promise<void> {
  const seasons = process.argv.slice(2).map(Number).filter(Number.isInteger);
  const { loadSeasonScoringData } = await import("@/db/utils/load-season");
  const out: Record<number, unknown> = {};
  for (const season of seasons) {
    const rows = computeStandings(await loadSeasonScoringData(season, false));
    out[season] = rows.map((r) => ({ ...r })).sort((a, b) => a.userId.localeCompare(b.userId));
  }
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}

main();
