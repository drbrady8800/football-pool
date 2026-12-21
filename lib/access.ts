import type { PicksWindow } from "@/lib/pick-lock";
import { normalizePlayerName, playerNameKey } from "@/lib/players";

export type PoolUser = { id: string; name: string; email: string | null; emailVerified: boolean; isAdmin: boolean; clerkUserId: string | null; easyMode: boolean; isViewer?: boolean; canSeeHidden?: boolean };
export type PlayerRow = { id: string; name: string; clerkUserId: string | null; lastSeason: number | null; isHidden?: boolean };
export type ClaimablePlayer = { id: string; name: string; lastSeason: number | null };
export type ClerkEmails = { primaryId: string | null; emails: { id: string; address: string; verified: boolean }[] };
export type ClaimRequest = { playerId: string } | { name: string };
export type ClaimDecision =
  | { kind: "already_linked"; playerId: string }
  | { kind: "claim"; playerId: string; email: string | null; emailVerified: boolean; isAdmin: boolean }
  | { kind: "create"; name: string; email: string | null; emailVerified: boolean; isAdmin: boolean }
  | { kind: "reject"; code: "taken" | "unknown_player" | "name_empty" | "name_taken" };
export type Viewer = { state: "signed_out" } | { state: "unlinked"; clerkUserId: string } | { state: "player"; user: PoolUser };
export type AccessDecision =
  | { ok: true; user: PoolUser }
  | { ok: false; status: 401 | 403; code: "signed_out" | "no_player" | "not_admin"; error: string };

// Emails only: player names use normalizePlayerName and playerNameKey.
const emailKey = (email: string) => email.trim().toLowerCase();

export type AccountEmail = { address: string; verified: boolean };

// The account's primary address, verified or not. Unverified ones are stored for
// receipts, but never count toward admin (see isAdminEmail's callers).
export function primaryEmail(account: ClerkEmails): AccountEmail | null {
  const primary = account.emails.find((e) => e.id === account.primaryId);
  if (!primary) return null;
  const address = emailKey(primary.address);
  return address === "" ? null : { address, verified: primary.verified };
}

export function verifiedPrimaryEmail(account: ClerkEmails): string | null {
  const primary = primaryEmail(account);
  return primary?.verified ? primary.address : null;
}

// Admin rights follow a stored address only when Clerk verified it.
export function isVerifiedAdmin(user: { email: string | null; emailVerified: boolean }, adminEmails: string | undefined): boolean {
  return user.emailVerified && isAdminEmail(user.email, adminEmails);
}

// "Uncle Paul mode": the read-only admin view. Same rule as admin: the address must be verified.
export function isVerifiedViewer(user: { email: string | null; emailVerified: boolean }, viewerEmails: string | undefined): boolean {
  return user.emailVerified && isViewerEmail(user.email, viewerEmails);
}

// Hidden players (the secret "AI" entry) are visible only to people in HIDDEN_PLAYER_VIEWERS, checked on
// every request and never stored. Unlike admin and viewer, the stored address need not be verified: some
// invited players never verified theirs. Being an admin grants nothing here: only the list does.
export function isHiddenPlayerViewer(user: { email: string | null }, hiddenViewerEmails: string | undefined): boolean {
  return isAdminEmail(user.email, hiddenViewerEmails);
}

// The one question every read of players or picks asks. Signed-out and unlinked visitors never see hidden players.
export function canSeeHiddenPlayers(viewer: Viewer): boolean {
  return viewer.state === "player" && viewer.user.canSeeHidden === true;
}

// Filters rows that carry an isHidden flag (anything not from a query-level filter: in-memory lists).
export function visiblePlayers<T extends { isHidden?: boolean }>(rows: T[], canSeeHidden: boolean): T[] {
  return canSeeHidden ? rows : rows.filter((r) => r.isHidden !== true);
}

export function isViewerEmail(email: string | null, viewerEmails: string | undefined): boolean {
  return isAdminEmail(email, viewerEmails);
}

export function isAdminEmail(email: string | null, adminEmails: string | undefined): boolean {
  if (!email || !adminEmails) return false;
  const wanted = emailKey(email);
  if (!wanted) return false;
  return adminEmails.split(",").map(emailKey).some((e) => e !== "" && e === wanted);
}

export function claimablePlayers(players: PlayerRow[]): ClaimablePlayer[] {
  return players
    .filter((p) => p.clerkUserId === null && p.isHidden !== true)
    .map((p) => ({ id: p.id, name: normalizePlayerName(p.name), lastSeason: p.lastSeason }))
    .sort((x, y) => {
      const a = playerNameKey(x.name);
      const b = playerNameKey(y.name);
      return a < b ? -1 : a > b ? 1 : 0;
    });
}

export function parseClaimRequest(body: unknown): ClaimRequest | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const { playerId, name } = body as Record<string, unknown>;
  if (typeof playerId === "string" && name === undefined) return { playerId };
  if (typeof name === "string" && playerId === undefined) return { name };
  return null;
}

export function decideClaim(args: {
  clerkUserId: string;
  request: ClaimRequest;
  players: PlayerRow[];
  email: AccountEmail | null;
  adminEmails: string | undefined;
}): ClaimDecision {
  const { clerkUserId, request, players, adminEmails } = args;
  const email = args.email?.address ?? null;
  const emailVerified = args.email?.verified ?? false;
  const own = players.find((p) => p.clerkUserId === clerkUserId);
  if (own) return { kind: "already_linked", playerId: own.id };
  const isAdmin = emailVerified && isAdminEmail(email, adminEmails);
  if ("playerId" in request) {
    // A hidden player is never claimable, and looks the same as one that does not exist.
    const target = players.find((p) => p.id === request.playerId && p.isHidden !== true);
    if (!target) return { kind: "reject", code: "unknown_player" };
    if (target.clerkUserId !== null) return { kind: "reject", code: "taken" };
    return { kind: "claim", playerId: target.id, email, emailVerified, isAdmin };
  }
  const name = normalizePlayerName(request.name);
  if (name === "") return { kind: "reject", code: "name_empty" };
  if (players.some((p) => playerNameKey(p.name) === playerNameKey(name))) return { kind: "reject", code: "name_taken" };
  return { kind: "create", name, email, emailVerified, isAdmin };
}

export function decideAccess(viewer: Viewer, needs: "player" | "admin" | "admin_view"): AccessDecision {
  if (viewer.state === "signed_out") return { ok: false, status: 401, code: "signed_out", error: "Sign in to continue" };
  if (viewer.state === "unlinked") {
    return { ok: false, status: 403, code: "no_player", error: "Reload the page to choose your player" };
  }
  if (needs === "admin" && !viewer.user.isAdmin) {
    return { ok: false, status: 403, code: "not_admin", error: "Only the pool admin can do this" };
  }
  if (needs === "admin_view" && !viewer.user.isAdmin && !viewer.user.isViewer) {
    return { ok: false, status: 403, code: "not_admin", error: "Only the pool admin can do this" };
  }
  return { ok: true, user: viewer.user };
}

// Where to return to after signing in or choosing a player: a path on this
// site, never another origin, and never the welcome or sign-in pages. The
// normalised result is what gets checked, since dot segments can turn a
// harmless-looking input into "//host".
const RETURN_BASE = "http://pool.invalid";
const isSameSitePath = (path: string) =>
  path.startsWith("/") && !path.startsWith("//") && !/[\\\u0000-\u001f\u007f]/.test(path);

export function safeReturnPath(from: string | null | undefined): string {
  if (!from || !isSameSitePath(from)) return "/";
  let out: string;
  try {
    const url = new URL(from, RETURN_BASE);
    if (url.origin !== RETURN_BASE) return "/";
    out = `${url.pathname}${url.search}${url.hash}`;
    if (!isSameSitePath(out) || new URL(out, RETURN_BASE).origin !== RETURN_BASE) return "/";
    if (/^\/(welcome|sign-in|continue)(\/|$)/.test(new URL(out, RETURN_BASE).pathname)) return "/";
  } catch {
    return "/";
  }
  return out;
}

// The sign-in page address that comes back through /continue, which decides between the picks
// page and `path`. Only Clerk's redirect after signing in and choosing a player lead to /continue.
export function signInHref(path: string): string {
  const back = safeReturnPath(path);
  const through = back === "/" ? "/continue" : `/continue?to=${encodeURIComponent(back)}`;
  return `/sign-in?redirect_url=${encodeURIComponent(through)}`;
}

// After signing in or choosing a player: someone with no picks in an open season goes to the
// picks page; everyone else goes back where they were.
export function nextAfterSignIn(args: { to: string | null | undefined; window: PicksWindow | null; hasPicks: boolean }): string {
  const { to, window, hasPicks } = args;
  if (window && window.state === "open" && !hasPicks) return `/picks?year=${window.season}`;
  return safeReturnPath(to);
}

// Where a signed-in request goes before the pick gate lets it through: unlinked people choose a
// player, and players with no submitted picks (admins excepted) go to the picks page while a
// season is open. null means let the request through.
// Paths the pick gate never touches (APIs, Clerk, sign-in, the post-sign-in hop).
export const PICK_GATE_OPEN_PATH = /^\/(api|trpc|__clerk|sign-in|continue)(\/|$)/;

export function pickGateRedirect(args: {
  pathname: string;
  year: string | null;
  viewer: Viewer;
  window: PicksWindow | null;
  submitted: boolean;
}): string | null {
  const { pathname, year, viewer, window, submitted } = args;
  if (viewer.state === "signed_out" || !window || window.state !== "open") return null;
  if (PICK_GATE_OPEN_PATH.test(pathname)) return null;
  if (viewer.state === "unlinked") return pathname === "/welcome" ? null : "/welcome";
  if (viewer.user.isAdmin || submitted) return null;
  const target = `/picks?year=${window.season}`;
  return pathname === "/picks" && year === String(window.season) ? null : target;
}
