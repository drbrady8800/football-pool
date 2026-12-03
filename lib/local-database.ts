// Decides whether a database URL provably points at this computer. Pure: the
// caller passes the environment. Reasons are fixed strings and never include
// the URL or host (they may be printed to a terminal or log).

export type LocalCheck = { ok: true } | { ok: false; reason: string };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function checkLocalDatabaseUrl(url: string | undefined, env: Record<string, string | undefined>): LocalCheck {
  if (!url) return { ok: false, reason: "POSTGRES_URL is not set" };
  if (env.VERCEL || env.VERCEL_ENV || env.NODE_ENV === "production") {
    return { ok: false, reason: "this looks like a deployment" };
  }
  const notLocal: LocalCheck = { ok: false, reason: "POSTGRES_URL does not point at this computer" };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return notLocal;
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") return notLocal;
  if (!LOCAL_HOSTS.has(parsed.hostname)) return notLocal;
  if (parsed.searchParams.has("host") || parsed.searchParams.has("hostaddr")) return notLocal;
  return { ok: true };
}

export function isLocalDatabaseUrl(url: string | undefined): boolean {
  return checkLocalDatabaseUrl(url, {}).ok;
}
