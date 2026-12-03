export type SubmissionSource = "csv" | "site";

// When two players merge, a season where either has a submission keeps ONE side's sheet whole
// (picks, tiebreaker and submission) and drops the other's. A site submission beats a csv one; on a
// tie the target ("into") keeps its own. null: neither submitted, so drafts merge game by game.
// merge_players in migration 0012 does the same in SQL; change both together.
export function keptSheetSide(from: SubmissionSource | null, into: SubmissionSource | null): "from" | "into" | null {
  if (from === null && into === null) return null;
  if (from !== null && (into === null || (from === "site" && into === "csv"))) return "from";
  return "into";
}
