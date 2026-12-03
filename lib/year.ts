// The season the person picked in the top bar. Pure: no imports.
export const YEAR_STORAGE_KEY = "fp:year";
export const FIRST_YEAR = 2024;

// A whole-number year from FIRST_YEAR to currentYear (inclusive), else null.
// Real seasons run FIRST_YEAR to realYear (default currentYear); a year in extraSeasons (the local Test season) is valid too.
export function parseYear(
  raw: string | null | undefined,
  currentYear: number,
  extraSeasons: readonly number[] = [],
  realYear: number = currentYear
): number | null {
  if (typeof raw !== "string" || !/^\d{4}$/.test(raw)) return null;
  const year = Number(raw);
  if (extraSeasons.includes(year)) return year;
  return year >= FIRST_YEAR && year <= realYear ? year : null;
}

// URL year wins, then the one remembered for this tab, then the current season.
// fixUrl: the URL has no valid year but a different one is remembered, so the URL should show it.
export function resolveYear(
  urlRaw: string | null,
  storedRaw: string | null,
  currentYear: number,
  extraSeasons: readonly number[] = [],
  realYear: number = currentYear
): { year: number; fixUrl: boolean } {
  const fromUrl = parseYear(urlRaw, currentYear, extraSeasons, realYear);
  if (fromUrl !== null) return { year: fromUrl, fixUrl: false };
  const stored = parseYear(storedRaw, currentYear, extraSeasons, realYear);
  if (stored !== null) return { year: stored, fixUrl: stored !== currentYear };
  return { year: currentYear, fixUrl: false };
}

// Sets or replaces ?year= on an internal path, keeping the other query and the #hash.
// Anything that is not a path on this site is returned unchanged.
export function withYear(href: string, year: number): string {
  if (!href.startsWith("/") || href.startsWith("//") || href.startsWith("/\\")) return href;
  const hashAt = href.indexOf("#");
  const hash = hashAt === -1 ? "" : href.slice(hashAt);
  const beforeHash = hashAt === -1 ? href : href.slice(0, hashAt);
  const queryAt = beforeHash.indexOf("?");
  const path = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt);
  const parts = queryAt === -1 ? [] : beforeHash.slice(queryAt + 1).split("&").filter((p) => p !== "");
  const isYear = (p: string) => p === "year" || p.startsWith("year=");
  const at = parts.findIndex(isYear);
  const kept = parts.filter((p, i) => i === at || !isYear(p));
  if (at === -1) kept.push(`year=${year}`);
  else kept[kept.indexOf(parts[at])] = `year=${year}`;
  const query = kept.join("&");
  return `${path}?${query}${hash}`;
}

// Seasons to list, newest first: configured seasons from FIRST_YEAR to currentYear, plus currentYear.
export function selectableSeasons(configSeasons: number[], currentYear: number): number[] {
  const years = new Set(configSeasons.filter((s) => s >= FIRST_YEAR && s <= currentYear));
  years.add(currentYear);
  return [...years].sort((a, b) => b - a);
}
