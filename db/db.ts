import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import schema from "@/db/schema";

// next dev re-evaluates this module on every reload; without the cache each
// reload opens a new pool while the old one still holds its connections.
const globalForDb = globalThis as typeof globalThis & { pgPool?: Pool };

function createPool(): Pool {
  const pool = new Pool({ connectionString: process.env.POSTGRES_URL });
  // The pool emits this when an idle client loses its connection; without a
  // listener it would end the process. Log the message only, never the client.
  pool.on("error", (error) => {
    console.error("Database pool error:", error.message);
  });
  return pool;
}

const pool = (globalForDb.pgPool ??= createPool());

const db = drizzle(pool, { schema });

export default db;
