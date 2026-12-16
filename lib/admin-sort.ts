import type { AdminPlayer } from "@/db/utils/pool-users";

export type SortKey = "name" | "signedUp" | "picks";
export type SortDir = "asc" | "desc";

// Lowest first means the ones who still need to act come first: not signed up, then nothing saved, then a draft, then submitted.
const rank = (player: AdminPlayer, key: Exclude<SortKey, "name">): number =>
  key === "signedUp" ? (player.linked ? 1 : 0) : { none: 0, draft: 1, submitted: 2 }[player.sheetStatus];

const byName = (a: AdminPlayer, b: AdminPlayer) =>
  a.name.trim().localeCompare(b.name.trim(), "en", { sensitivity: "base" }) || a.id.localeCompare(b.id);

export function sortPlayers(players: AdminPlayer[], key: SortKey, dir: SortDir): AdminPlayer[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...players].sort((a, b) => {
    const diff = key === "name" ? byName(a, b) : rank(a, key) - rank(b, key);
    return diff !== 0 ? sign * diff : byName(a, b);
  });
}
