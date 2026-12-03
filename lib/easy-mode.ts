import type { Viewer } from "@/lib/access";

export const EASY_COOKIE = "fp_easy";

// Anything but exactly "1" (tampered, stale, empty, oversized) is off.
export function parseEasyCookie(value: string | undefined): boolean {
  return value === "1";
}

export function easyCookie(on: boolean): string {
  return `${EASY_COOKIE}=${on ? 1 : 0}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

// A player's account wins; everyone else uses the cookie.
export function resolveEasyMode(viewer: Viewer, cookie: string | undefined): boolean {
  return viewer.state === "player" ? viewer.user.easyMode : parseEasyCookie(cookie);
}

// { on: boolean } and nothing else.
export function parseEasyModeBody(body: unknown): boolean | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  const on = (body as { on?: unknown }).on;
  return keys.length === 1 && keys[0] === "on" && typeof on === "boolean" ? on : null;
}
