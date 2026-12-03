// Shared by seed.ts and reset.ts: the local-only check, the database error
// messages and the one transaction. Never imported by app/.
import { checkLocalDatabaseUrl } from "@/lib/local-database";

export function refuseUnlessLocal(): string {
  const url = process.env.POSTGRES_URL;
  const check = checkLocalDatabaseUrl(url, process.env);
  if (!check.ok) {
    console.error("Stopped: the mock season only goes into a database on this computer.");
    console.error(`POSTGRES_URL must point at localhost, 127.0.0.1 or ::1 (reason: ${check.reason}). Nothing was changed.`);
    process.exit(1);
  }
  return url!;
}

function causeChain(error: unknown): { code?: unknown; message?: unknown }[] {
  const chain: { code?: unknown; message?: unknown }[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    chain.push(current as { code?: unknown; message?: unknown });
    current = (current as { cause?: unknown }).cause;
  }
  return chain;
}

export function describeDatabaseError(error: unknown): string {
  const chain = causeChain(error);
  if (chain.some((e) => e.code === "42703" || e.code === "42P01")) {
    return "The database is missing tables or columns this code needs. Run npm run db:migrate first.";
  }
  const withCode = chain.find((e) => typeof e.code === "string") ?? chain[chain.length - 1];
  const message = typeof withCode?.message === "string" && withCode.message ? withCode.message : String(error);
  return `Couldn't write the mock season: ${message.split("\n")[0]}`;
}
