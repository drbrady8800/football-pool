import type { AdminPlayer } from "@/db/utils/pool-users";

export type ExportLists = {
  submitted: string[];
  notSubmitted: string[];
  notSignedUp: string[];
};

// How many seasons back a player who never signed up still counts as part of the pool.
const RECENT_SEASONS = 3;

const sortText = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "base" });
// The same name twice (any case) is one entry in a paste-able list.
const unique = (items: string[]) => [...new Map(items.map((i) => [i.toLowerCase(), i])).values()];

// The three copy-paste lists on the admin page, as player names: signed up and
// submitted, signed up but not submitted (drafts included), and recent players
// who have not signed up.
export function exportLists(players: AdminPlayer[], season: number): ExportLists {
  const submitted: string[] = [];
  const notSubmitted: string[] = [];
  const notSignedUp: string[] = [];
  for (const player of players) {
    const name = player.name.trim();
    if (name === "") continue;
    if (player.linked) (player.sheetStatus === "submitted" ? submitted : notSubmitted).push(name);
    else if (player.lastSeason !== null && player.lastSeason > season - RECENT_SEASONS) notSignedUp.push(name);
  }
  return { submitted: unique(submitted).sort(sortText), notSubmitted: unique(notSubmitted).sort(sortText), notSignedUp: unique(notSignedUp).sort(sortText) };
}
