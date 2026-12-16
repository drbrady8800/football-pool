import type { AdminPlayer } from "@/db/utils/pool-users";

export type ExportLists = {
  submitted: string[];
  notSubmitted: string[];
  notSignedUp: string[];
  noEmail: number;
};

// How many seasons back a player who never signed up still counts as part of the pool.
const RECENT_SEASONS = 3;

const sortText = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "base" });
const unique = (items: string[]) => [...new Set(items)];

// The three copy-paste lists on the admin page. Emails for people who signed up
// (split by whether they submitted); names only for recent players who have not,
// since there is no email on file for them.
export function exportLists(players: AdminPlayer[], season: number): ExportLists {
  const submitted: string[] = [];
  const notSubmitted: string[] = [];
  const notSignedUp: string[] = [];
  let noEmail = 0;
  for (const player of players) {
    if (player.linked) {
      const email = player.email?.trim().toLowerCase() ?? "";
      if (email === "") noEmail += 1;
      else (player.sheetStatus === "submitted" ? submitted : notSubmitted).push(email);
    } else if (player.lastSeason !== null && player.lastSeason > season - RECENT_SEASONS) {
      notSignedUp.push(player.name.trim());
    }
  }
  return {
    submitted: unique(submitted).sort(sortText),
    notSubmitted: unique(notSubmitted).sort(sortText),
    notSignedUp: unique(notSignedUp).sort(sortText),
    noEmail
  };
}
