import "server-only";

import { sql } from "drizzle-orm";

import db from "@/db/db";

export type MergeCode = "same_player" | "not_found" | "both_linked";
export type MergeSummary = {
  from: string;
  into: string;
  accountMoves: boolean;
  email: string | null;
  picksMoved: number;
  picksDropped: number;
  seasons: { season: number; moved: number; dropped: number; score: "moved" | "dropped" | null; submission: "moved" | "dropped" | null }[];
};
export type MergeConfirm = Omit<MergeSummary, "from" | "into">;

export class MergeError extends Error {
  code: MergeCode | "changed";
  constructor(code: MergeCode | "changed") {
    super(code);
    this.name = "MergeError";
    this.code = code;
  }
}

const CODES: readonly string[] = ["same_player", "not_found", "both_linked"];

// merge_players raises these as plain text; Drizzle wraps the pg error in
// error.cause, so walk the chain.
export function mergeErrorCode(error: unknown): MergeCode | null {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth++) {
    const message = current.message.trim();
    if (CODES.includes(message)) return message as MergeCode;
    current = current.cause;
  }
  return null;
}

type Row = { season: number; id?: string };
type MergeResult = {
  from: { clerk_user_id: string | null; email: string | null };
  movedPicks: Row[];
  droppedPicks: Row[];
  movedScores: Row[];
  droppedScores: Row[];
  movedSubmissions?: Row[]; // absent in merges recorded before submissions existed
  droppedSubmissions?: Row[];
};

export function summarizeMerge(from: string, into: string, result: MergeResult): MergeSummary {
  const count = (rows: Row[], season: number) => rows.filter((r) => r.season === season).length;
  const movedSubs = result.movedSubmissions ?? [];
  const droppedSubs = result.droppedSubmissions ?? [];
  const all = [result.movedPicks, result.droppedPicks, result.movedScores, result.droppedScores, movedSubs, droppedSubs].flat();
  const years = [...new Set(all.map((r) => r.season))].sort((a, b) => b - a);
  return {
    from,
    into,
    accountMoves: result.from.clerk_user_id !== null,
    email: result.from.email || null,
    picksMoved: result.movedPicks.length,
    picksDropped: result.droppedPicks.length,
    seasons: years.map((season) => ({
      season,
      moved: count(result.movedPicks, season),
      dropped: count(result.droppedPicks, season),
      score: count(result.movedScores, season) > 0 ? "moved" : count(result.droppedScores, season) > 0 ? "dropped" : null,
      submission: count(movedSubs, season) > 0 ? "moved" : count(droppedSubs, season) > 0 ? "dropped" : null
    }))
  };
}

class Rollback extends Error {}

async function run(
  fromId: string,
  intoId: string,
  decide: (summary: MergeSummary) => void
): Promise<MergeSummary> {
  let summary: MergeSummary | undefined;
  try {
    await db.transaction(async (tx) => {
      const res = await tx.execute(sql`select merge_players(${fromId}::uuid, ${intoId}::uuid) as result`);
      summary = summarizeMerge(fromId, intoId, res.rows[0].result as MergeResult);
      decide(summary);
    });
  } catch (error) {
    if (error instanceof Rollback && summary) return summary;
    if (error instanceof MergeError) throw error;
    const code = mergeErrorCode(error);
    if (code) throw new MergeError(code);
    throw error;
  }
  return summary as MergeSummary;
}

// Runs the real function and rolls it back: what the admin sees is what the
// merge would do.
export function previewMerge(fromId: string, intoId: string): Promise<MergeSummary> {
  return run(fromId, intoId, () => {
    throw new Rollback();
  });
}

// Fixed key order, so the comparison does not depend on how the client sent it.
const canonical = (s: MergeConfirm) =>
  JSON.stringify([
    s.accountMoves,
    s.email,
    s.picksMoved,
    s.picksDropped,
    s.seasons.map((x) => [x.season, x.moved, x.dropped, x.score, x.submission])
  ]);

export function sameSummary(a: MergeConfirm, b: MergeConfirm): boolean {
  return canonical(a) === canonical(b);
}

// One transaction; if the summary differs from the one shown, it rolls back.
export function mergePlayers(fromId: string, intoId: string, confirm: MergeConfirm): Promise<MergeSummary> {
  return run(fromId, intoId, (summary) => {
    if (!sameSummary(summary, confirm)) throw new MergeError("changed");
  });
}
