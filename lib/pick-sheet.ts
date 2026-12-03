import type { BracketSlot, CfpSlot } from "@/lib/cfp";
import { applyBracketPick, pickedLoser, pruneBracket, type ClearedPick, type SlotWinners } from "@/lib/user-bracket";
import { isUuid } from "@/lib/utils";

export type SheetGame = { id: string; cfpSlot: number | null; homeTeamId: string | null; awayTeamId: string | null };
export type StoredPick = { gameId: string; winningTeamId: string; losingTeamId: string; source: "csv" | "site" };
export type PickChoice = { gameId: string; winningTeamId: string };
export type ClearedGamePick = ClearedPick & { gameId: string };
export type PickSaveCode = "bad_request" | "bad_score" | "unknown_game" | "not_ready" | "not_playing" | "not_open" | "locked" | "already_submitted";
export type PickSavePlan = {
  // source is only set to "csv" for a playoff pick re-pointed without being chosen
  upserts: (Omit<StoredPick, "source"> & { source?: "csv" })[];
  deletes: string[];
  cleared: ClearedGamePick[];
  picks: StoredPick[];
};

type PlanInput = { bracket: BracketSlot[] | null; games: SheetGame[]; stored: StoredPick[]; choices: PickChoice[] };
type PlanResult = { ok: true; plan: PickSavePlan } | { ok: false; code: PickSaveCode; gameId: string };

export function planPickSave({ bracket, games, stored, choices }: PlanInput): PlanResult {
  const gameById = new Map(games.map((g) => [g.id, g]));
  const gameBySlot = new Map<number, SheetGame>();
  if (bracket) for (const g of games) if (g.cfpSlot !== null) gameBySlot.set(g.cfpSlot, g);
  const storedByGame = new Map(stored.map((p) => [p.gameId, p]));

  // stored playoff winners are the start; they are not pruned first
  let winners: SlotWinners = {};
  if (bracket) {
    for (const p of stored) {
      const g = gameById.get(p.gameId);
      if (g && g.cfpSlot !== null) winners[g.cfpSlot as CfpSlot] = p.winningTeamId;
    }
  }
  const chosen = new Map<string, string>(); // gameId -> winner
  const cleared: ClearedGamePick[] = [];
  const bowlUpserts = new Map<string, Omit<StoredPick, "source">>();

  for (const c of choices) {
    const g = gameById.get(c.gameId);
    if (!g) return { ok: false, code: "unknown_game", gameId: c.gameId };
    if (g.cfpSlot === null) {
      if (g.homeTeamId === null || g.awayTeamId === null) return { ok: false, code: "not_ready", gameId: c.gameId };
      if (c.winningTeamId !== g.homeTeamId && c.winningTeamId !== g.awayTeamId) return { ok: false, code: "not_playing", gameId: c.gameId };
      const losingTeamId = c.winningTeamId === g.homeTeamId ? g.awayTeamId : g.homeTeamId;
      bowlUpserts.set(g.id, { gameId: g.id, winningTeamId: c.winningTeamId, losingTeamId });
      chosen.set(g.id, c.winningTeamId);
      continue;
    }
    if (!bracket) return { ok: false, code: "unknown_game", gameId: c.gameId };
    const slot = g.cfpSlot as CfpSlot;
    const r = applyBracketPick(bracket, winners, slot, c.winningTeamId);
    if (!r.ok) return { ok: false, code: r.code, gameId: c.gameId };
    winners = r.winners;
    chosen.set(g.id, c.winningTeamId);
    for (const x of r.cleared) {
      const cg = gameBySlot.get(x.slot);
      if (cg && !cleared.some((y) => y.gameId === cg.id)) cleared.push({ ...x, gameId: cg.id });
    }
  }

  const upserts: PickSavePlan["upserts"] = [...bowlUpserts.values()].filter((u) => {
    const s = storedByGame.get(u.gameId);
    return !(s && s.source === "site" && s.winningTeamId === u.winningTeamId && s.losingTeamId === u.losingTeamId);
  });
  const deletes: string[] = [];

  if (bracket) {
    for (const [slot, g] of gameBySlot) {
      const s = storedByGame.get(g.id);
      const w = winners[slot as CfpSlot];
      if (w === undefined) {
        // only a pick that one of the choices cleared goes; a stored pick that already
        // did not fit the bracket is left alone, never blamed on an unrelated tap
        if (s && cleared.some((c) => c.gameId === g.id)) deletes.push(g.id);
        continue;
      }
      const loser = pickedLoser(bracket, winners, slot as CfpSlot);
      if (loser === null) continue;
      const unchangedSite = s && s.source === "site" && s.winningTeamId === w && s.losingTeamId === loser;
      if (chosen.has(g.id)) {
        if (!unchangedSite) upserts.push({ gameId: g.id, winningTeamId: w, losingTeamId: loser });
      } else if (s && (s.winningTeamId !== w || s.losingTeamId !== loser)) {
        // re-pointed, not chosen: a CSV pick stays a CSV pick
        upserts.push({ gameId: g.id, winningTeamId: w, losingTeamId: loser, ...(s.source === "csv" ? { source: "csv" as const } : {}) });
      }
    }
  }

  const upsertById = new Map(upserts.map((u) => [u.gameId, u]));
  const gone = new Set(deletes);
  const picks: StoredPick[] = stored
    .filter((p) => !gone.has(p.gameId))
    .map((p) => {
      const u = upsertById.get(p.gameId);
      return u ? { gameId: u.gameId, winningTeamId: u.winningTeamId, losingTeamId: u.losingTeamId, source: u.source ?? ("site" as const) } : p;
    });
  for (const u of upserts) if (!storedByGame.has(u.gameId)) picks.push({ gameId: u.gameId, winningTeamId: u.winningTeamId, losingTeamId: u.losingTeamId, source: "site" });
  cleared.sort((a, b) => a.slot - b.slot);
  return { ok: true, plan: { upserts, deletes, cleared, picks } };
}

export function parsePickSaveBody(body: unknown): { choices: PickChoice[]; score?: number } | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const { choices, score } = body as { choices?: unknown; score?: unknown };
  if (choices === undefined && score === undefined) return null;
  const out: { choices: PickChoice[]; score?: number } = { choices: [] };
  if (choices !== undefined) {
    if (!Array.isArray(choices) || choices.length < 1 || choices.length > 100) return null;
    const seen = new Set<string>();
    for (const c of choices) {
      if (typeof c !== "object" || c === null) return null;
      const { gameId, winningTeamId } = c as Record<string, unknown>;
      if (typeof gameId !== "string" || typeof winningTeamId !== "string") return null;
      if (!isUuid(gameId) || !isUuid(winningTeamId) || seen.has(gameId)) return null;
      seen.add(gameId);
      out.choices.push({ gameId, winningTeamId });
    }
  }
  if (score !== undefined) {
    if (typeof score !== "number" || !Number.isInteger(score) || score < 0 || score > 200) return null;
    out.score = score;
  }
  return out;
}

export function pickProgress(games: SheetGame[], picks: { gameId: string }[]): { picked: number; total: number; label: string } {
  const ids = new Set(games.map((g) => g.id));
  const picked = new Set(picks.filter((p) => ids.has(p.gameId)).map((p) => p.gameId)).size;
  return { picked, total: games.length, label: `${picked} of ${games.length} picked` };
}

export type SheetMissing = { bowls: string[]; slots: number[]; tiebreaker: boolean };
export type SheetCompleteness = { complete: boolean; picked: number; total: number; missing: SheetMissing };

// All or nothing: a sheet can be submitted only when every bowl has a pick for one of its two teams,
// every playoff slot has a pick that fits the player's own bracket, and the tiebreaker is filled.
// `total` counts games (bowls and playoff slots); the tiebreaker is reported separately.
export function sheetCompleteness(input: {
  bracket: BracketSlot[] | null;
  games: SheetGame[];
  picks: { gameId: string; winningTeamId: string }[];
  score: number | null;
}): SheetCompleteness {
  const byGame = new Map(input.picks.map((p) => [p.gameId, p.winningTeamId]));
  const bowls: string[] = [];
  const slots: number[] = [];
  const winners: SlotWinners = {};
  let picked = 0;
  for (const g of input.games) {
    const w = byGame.get(g.id);
    if (g.cfpSlot !== null && input.bracket) {
      if (w === undefined) slots.push(g.cfpSlot);
      else winners[g.cfpSlot as CfpSlot] = w;
    } else if (w === undefined || g.homeTeamId === null || g.awayTeamId === null || (w !== g.homeTeamId && w !== g.awayTeamId)) {
      bowls.push(g.id);
    } else picked++;
  }
  if (input.bracket) {
    const kept = pruneBracket(input.bracket, winners).winners;
    for (const g of input.games) {
      if (g.cfpSlot === null) continue;
      const slot = g.cfpSlot as CfpSlot;
      if (winners[slot] === undefined) continue;
      if (kept[slot] === undefined) slots.push(slot);
      else picked++;
    }
    // a bracket slot with no game row cannot be picked
    for (const s of input.bracket) if (!input.games.some((g) => g.cfpSlot === s.slot)) slots.push(s.slot);
  }
  slots.sort((a, b) => a - b);
  const total = input.games.length + (input.bracket ? input.bracket.filter((s) => !input.games.some((g) => g.cfpSlot === s.slot)).length : 0);
  const missing = { bowls, slots, tiebreaker: input.score === null };
  return { complete: bowls.length === 0 && slots.length === 0 && input.score !== null, picked, total, missing };
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// "12 of 31 picks, tiebreaker missing"
export function sheetProgressLabel(c: SheetCompleteness): string {
  return `${c.picked} of ${c.total} picks${c.missing.tiebreaker ? ", tiebreaker missing" : ""}`;
}

// Why Submit is off, in plain words; null when it can be pressed.
export function describeMissing(m: SheetMissing): string {
  const left: string[] = [];
  if (m.bowls.length > 0) left.push(count(m.bowls.length, "bowl game", "bowl games"));
  if (m.slots.length > 0) left.push(count(m.slots.length, "playoff game", "playoff games"));
  if (m.tiebreaker) left.push("the tiebreaker");
  return left.length > 0 ? `Still to do: ${left.join(", ")}.` : "";
}

export type TiebreakerBlock = { problem: boolean; blank: boolean; failed: boolean; saving: boolean };

export function submitBlocker(c: SheetCompleteness | null, state: { saving: boolean; tiebreaker: TiebreakerBlock }): string | null {
  if (c === null) return "Loading your sheet.";
  const t = state.tiebreaker;
  if (t.problem) return "Fix the tiebreaker first: a whole number from 0 to 200.";
  if (t.failed) return "Your tiebreaker did not save. Tap outside the box to try again.";
  const left = describeMissing({ ...c.missing, tiebreaker: c.missing.tiebreaker || t.blank });
  if (left) return left;
  if (state.saving || t.saving) return "Saving your latest change. One moment.";
  return null;
}

const MESSAGES: Record<PickSaveCode | "incomplete" | "network", string> = {
  incomplete: "Your sheet is not finished yet. Pick every game and enter the tiebreaker first.",
  already_submitted: "You already submitted your picks, so they can't be changed.",
  locked: "Picks are locked. The first game has started, so this pick was not saved.",
  not_open: "Picks for this season are not open yet.",
  not_ready: "Pick the games that lead to this one first.",
  not_playing: "That team is not in this game in your bracket. Tap one of the two teams shown.",
  unknown_game: "This game is not part of this season's picks. Reload the page.",
  bad_score: "Enter the total points as a whole number from 0 to 200.",
  bad_request: "That pick could not be read. Reload the page and try again.",
  network: "Not saved. Check your internet connection, then tap your pick again."
};

export function pickSaveMessage(code: PickSaveCode | "incomplete" | "network"): string {
  return MESSAGES[code];
}

export type PendingSave = { choice: PickChoice } | { score: number };

// The sheet as the player sees it: the last server-confirmed picks with every save still waiting
// or running applied on top, in tap order. A save that failed is simply no longer in the list.
export function replayPending(input: {
  bracket: BracketSlot[] | null;
  games: SheetGame[];
  picks: StoredPick[];
  score: number | null;
  pending: PendingSave[];
}): { picks: StoredPick[]; score: number | null; cleared: ClearedGamePick[] } {
  let { picks, score } = input;
  let cleared: ClearedGamePick[] = [];
  for (const save of input.pending) {
    if ("score" in save) {
      score = save.score;
      continue;
    }
    const r = planPickSave({ bracket: input.bracket, games: input.games, stored: picks, choices: [save.choice] });
    if (r.ok) {
      picks = r.plan.picks;
      cleared = r.plan.cleared;
    }
  }
  return { picks, score, cleared };
}
