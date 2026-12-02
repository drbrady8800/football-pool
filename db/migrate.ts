// Applies db/migrations, like `drizzle-kit migrate`, but prints why it failed:
// drizzle-kit exits 1 without the database error, and a migration's
// "Phase N migration stopped: ..." message is the only diagnostic a failed
// deploy leaves. Run by `npm run db:migrate` (vercel.json runs it on deploy).
import * as dotenv from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

// Same source as drizzle.config.ts: .env.local locally, never overriding a
// variable that is already set (Vercel sets it directly).
dotenv.config({ path: ".env.local", quiet: true });

// drizzle-kit's defaults (drizzle.config.ts sets neither), so migrations it
// applied are recognised and not run again.
const MIGRATIONS = { migrationsFolder: "./db/migrations", migrationsTable: "__drizzle_migrations", migrationsSchema: "drizzle" };

type ChainLink = Error & { query?: unknown; params?: unknown; detail?: unknown; hint?: unknown; where?: unknown };

// Every error in the cause chain. A DrizzleQueryError's message is the whole
// statement, so only its first line is shown; the pg error below it carries
// the reason. The connection string is never part of either.
function describeError(error: unknown): string[] {
  const lines: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 10 && current !== undefined && current !== null; depth++) {
    if (!(current instanceof Error)) {
      lines.push(String(current));
      break;
    }
    const e = current as ChainLink;
    if ("query" in e && "params" in e) {
      const firstLine = String(e.query).trim().split("\n")[0].slice(0, 200);
      lines.push(`Failed statement: ${firstLine}`);
    } else if (e instanceof AggregateError) {
      // A refused connection: one error per address tried, with an empty message.
      for (const inner of e.errors) lines.push(inner instanceof Error ? inner.message : String(inner));
    } else {
      lines.push(e.message || String((e as { code?: unknown }).code ?? e.name));
      for (const field of ["detail", "hint", "where"] as const) {
        if (typeof e[field] === "string" && e[field] !== "") lines.push(`  ${field}: ${e[field]}`);
      }
    }
    current = e.cause;
  }
  return lines;
}

async function main(): Promise<number> {
  if (!process.env.POSTGRES_URL) {
    console.error("db:migrate: POSTGRES_URL is not set");
    return 1;
  }
  const pool = new Pool({ connectionString: process.env.POSTGRES_URL });
  pool.on("error", () => {});
  try {
    await migrate(drizzle(pool), MIGRATIONS);
    console.log("db:migrate: done; the database is up to date");
    return 0;
  } catch (error) {
    console.error("db:migrate: failed; no pending migration was applied");
    for (const line of describeError(error)) console.error(line);
    return 1;
  } finally {
    await pool.end().catch(() => {});
  }
}

main().then((code) => process.exit(code));
