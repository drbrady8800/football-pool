import "server-only";

// Checked by shape, not instanceof: db/db.ts loads drizzle-orm with require,
// whose DrizzleQueryError is a different class from the imported one.
function isDrizzleQueryError(error: Error): boolean {
  return "query" in error && "params" in error;
}

// A DrizzleQueryError's own message is the SQL text and its parameters, so
// never return it: use the database error it wraps.
export function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) return "Unknown error";

  let current: unknown = error;
  while (current instanceof Error && isDrizzleQueryError(current)) {
    current = current.cause;
  }
  return current instanceof Error ? current.message : "Database error";
}
