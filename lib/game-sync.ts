import { getSlotPointValue, resolveMatchups, slotForMatchup, type SeasonConfig } from "@/lib/cfp";
import type { GameApiResponse } from "@/lib/server/cfbd";

// Plans a games sync for one season without touching the database: which rows
// to insert and which fields of which rows to change. CFP games are placed by
// their teams (lib/cfp.ts slotForMatchup), never by date or name.

export type SyncGame = {
  id: string;
  season: number;
  name: string | null;
  gameDate: Date;
  homeTeamId: string | null;
  awayTeamId: string | null;
  winningTeamId: string | null;
  homeTeamScore: number | null;
  awayTeamScore: number | null;
  isComplete: boolean;
  cfpSlot: number | null;
  pointValue: number;
};
export type ApiGame = Pick<
  GameApiResponse,
  "season" | "startDate" | "completed" | "homeTeam" | "awayTeam" | "homePoints" | "awayPoints" | "notes"
>;
type NewGame = Omit<SyncGame, "id">;
export type GameSyncPlan = {
  inserts: NewGame[];
  updates: { id: string; set: Partial<SyncGame> }[];
  unchanged: number;
  warnings: string[];
};
export type GameSyncInput = {
  config: SeasonConfig;
  // team name -> teams.id
  teamIds: Map<string, string>;
  dbGames: SyncGame[];
  apiGames: ApiGame[];
  insert: boolean;
};

const CFP_NAME = /^(College Football Playoff|CFP)\b/i;
const FIELDS = [
  "season", "name", "gameDate", "homeTeamId", "awayTeamId", "winningTeamId",
  "homeTeamScore", "awayTeamScore", "isComplete", "cfpSlot", "pointValue"
] as const;

// The winner is whoever has more points; a tie has none. Callers pass only final games (an API game counts once CFBD says completed).
export function winnerFromScore(
  game: Pick<ApiGame, "homePoints" | "awayPoints">,
  homeId: string | null,
  awayId: string | null
): string | null {
  const { homePoints, awayPoints } = game;
  if (homePoints == null || awayPoints == null) return null;
  if (homePoints > awayPoints) return homeId;
  if (homePoints < awayPoints) return awayId;
  return null;
}

type Entry = { orig: SyncGame | null; cur: NewGame; fromApi: boolean; claimed: boolean };

const same = (a: unknown, b: unknown) =>
  a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;
const hasTeams = (g: NewGame, a: string, b: string) =>
  (g.homeTeamId === a && g.awayTeamId === b) || (g.homeTeamId === b && g.awayTeamId === a);
const show = (v: unknown) => (v instanceof Date ? v.toISOString() : v === null ? "none" : String(v));

export function planGameSync({ config, teamIds, dbGames, apiGames, insert }: GameSyncInput): GameSyncPlan {
  const { season, bracket } = config;
  const warnings: string[] = [];
  const teamName = new Map([...teamIds].map(([name, id]) => [id, name]));
  const nameOf = (id: string | null) => (id === null ? "TBD" : (teamName.get(id) ?? id));

  const missing = config.teams.filter((t) => !teamIds.has(t));
  if (missing.length > 0) {
    warnings.push(`Not in the teams table: ${missing.join(", ")}. Run Update Teams, then sync again.`);
  }

  const entries: Entry[] = dbGames
    .filter((g) => g.season === season)
    .map((orig) => {
      const { id: _id, ...cur } = orig;
      return { orig, cur, fromApi: false, claimed: false };
    });
  const label = (g: NewGame) =>
    g.cfpSlot !== null
      ? `Slot ${g.cfpSlot} (${g.name ?? "CFP game"})`
      : `${g.name ?? `${nameOf(g.homeTeamId)} vs ${nameOf(g.awayTeamId)}`} (${g.gameDate.toISOString().slice(0, 10)})`;

  // A closed season's complete games are never changed; what sync would have
  // changed is reported once per game.
  const closedNotes = new Map<Entry, string[]>();
  const noteClosed = (e: Entry, note: string) => closedNotes.set(e, [...(closedNotes.get(e) ?? []), note]);
  const frozen = (e: Entry) => config.closed && e.cur.isComplete;

  // A complete game always has a winner, so its picks get scored.
  for (const e of entries) {
    const g = e.cur;
    if (!g.isComplete || g.winningTeamId !== null) continue;
    const winner = winnerFromScore({ homePoints: g.homeTeamScore, awayPoints: g.awayTeamScore }, g.homeTeamId, g.awayTeamId);
    if (frozen(e)) noteClosed(e, "no winner stored");
    else if (winner !== null) g.winningTeamId = winner;
    else warnings.push(`${label(g)} is complete but has no winner and no two different scores.`);
  }

  // The bracket with team names replaced by ids ("" for a team not in the DB).
  const idBracket = bracket?.map((s) => ({
    ...s,
    entrants: s.entrants.map((e) => ("team" in e ? { team: teamIds.get(e.team) ?? "" } : e)) as typeof s.entrants
  }));
  // Each slot's teams as decided by complete games only.
  const derived = (): Record<number, [string | null, string | null]> => {
    if (!idBracket) return {};
    const winners: Record<number, string> = {};
    for (const { cur } of entries) {
      if (cur.cfpSlot !== null && cur.isComplete && cur.winningTeamId !== null) winners[cur.cfpSlot] = cur.winningTeamId;
    }
    const out = resolveMatchups(idBracket, winners);
    for (const slot in out) out[slot] = out[slot].map((t) => t || null) as [string | null, string | null];
    return out;
  };

  const slotEntry = (slot: number) => entries.find((e) => e.cur.cfpSlot === slot);
  const unslotted = (pred: (g: NewGame) => boolean) =>
    entries.find((e) => !e.claimed && e.cur.cfpSlot === null && pred(e.cur));
  const sameNameAndKickoff = (notes: string | null, date: Date) => (g: NewGame) =>
    notes !== null && g.name === notes && g.gameDate.getTime() === date.getTime();

  // Writes CFBD's view of a game into a planned row, in the row's own
  // home/away order when it already has the same two teams.
  const applyApi = (e: Entry, api: ApiGame, homeId: string, awayId: string, gameDate: Date) => {
    const scored = api.homePoints != null && api.awayPoints != null;
    if (api.completed && !scored) {
      warnings.push(`${label(e.cur)}: CFBD marks it complete without two scores, so it stays not complete.`);
    }
    const flip = e.cur.homeTeamId === awayId && e.cur.awayTeamId === homeId;
    const [home, away] = flip ? [awayId, homeId] : [homeId, awayId];
    const [homeScore, awayScore] = flip ? [api.awayPoints, api.homePoints] : [api.homePoints, api.awayPoints];
    const next: Partial<NewGame> = {
      gameDate,
      homeTeamId: home,
      awayTeamId: away,
      homeTeamScore: homeScore ?? null,
      awayTeamScore: awayScore ?? null,
      winningTeamId: api.completed && scored ? winnerFromScore({ homePoints: homeScore, awayPoints: awayScore }, home, away) : null,
      isComplete: api.completed && scored,
      ...(api.notes != null ? { name: api.notes } : {})
    };
    if (frozen(e)) {
      for (const key of FIELDS) {
        if (key in next && !same(next[key], e.cur[key])) {
          const value = (v: unknown) => (key.endsWith("TeamId") && v !== null ? nameOf(v as string) : show(v));
          noteClosed(e, `CFBD has ${key.replace(/Id$/, "")} ${value(next[key])}, stored ${value(e.cur[key])}`);
        }
      }
      return;
    }
    Object.assign(e.cur, next);
  };

  const usable = apiGames.flatMap((api) => {
    const homeId = config.teams.includes(api.homeTeam) ? teamIds.get(api.homeTeam) : undefined;
    const awayId = config.teams.includes(api.awayTeam) ? teamIds.get(api.awayTeam) : undefined;
    if (!homeId || !awayId) return [];
    const gameDate = new Date(api.startDate);
    if (Number.isNaN(gameDate.getTime())) {
      warnings.push(`${api.homeTeam} vs ${api.awayTeam}: CFBD start date "${api.startDate}" is not a date; skipped.`);
      return [];
    }
    const slot = bracket ? slotForMatchup(bracket, api.homeTeam, api.awayTeam) : null;
    return [{ api, homeId, awayId, gameDate, slot }];
  });
  const matchup = (api: ApiGame) => `${api.homeTeam} vs ${api.awayTeam}`;

  // CFP games, in slot order so a result fills the next round in this sync.
  const seenSlots = new Set<number>();
  const slotted = usable.filter((u) => u.slot !== null).sort((a, b) => a.slot! - b.slot!);
  for (const { api, homeId, awayId, gameDate, slot: s } of slotted) {
    const slot = s!;
    if (seenSlots.has(slot)) {
      warnings.push(`Slot ${slot}: CFBD lists a second game for it (${matchup(api)}); skipped.`);
      continue;
    }
    const expected = derived()[slot].filter((t): t is string => t !== null);
    const wrong = expected.filter((t) => t !== homeId && t !== awayId);
    if (wrong.length > 0) {
      warnings.push(
        `Slot ${slot}: CFBD lists ${matchup(api)}, but finished games put ${expected.map(nameOf).join(" and ")} there; skipped.`
      );
      continue;
    }
    seenSlots.add(slot);
    const e =
      slotEntry(slot) ??
      unslotted((g) => hasTeams(g, homeId, awayId)) ??
      unslotted(sameNameAndKickoff(api.notes, gameDate));
    if (!e) {
      if (!insert) {
        warnings.push(`Slot ${slot} (${matchup(api)}) is not in the database; run Ingest Games to add it.`);
        continue;
      }
      const name = api.notes ?? bracket!.find((b) => b.slot === slot)!.name;
      const cur: NewGame = {
        season, name, gameDate, homeTeamId: null, awayTeamId: null, winningTeamId: null,
        homeTeamScore: null, awayTeamScore: null, isComplete: false, cfpSlot: slot, pointValue: getSlotPointValue(slot)
      };
      const created: Entry = { orig: null, cur, fromApi: true, claimed: true };
      entries.push(created);
      applyApi(created, api, homeId, awayId, gameDate);
      continue;
    }
    e.claimed = true;
    if (e.cur.isComplete && !hasTeams(e.cur, homeId, awayId)) {
      warnings.push(
        `Slot ${slot} is finished as ${nameOf(e.cur.homeTeamId)} vs ${nameOf(e.cur.awayTeamId)}; CFBD's ${matchup(api)} was not applied.`
      );
      continue;
    }
    e.fromApi = true;
    if (e.cur.cfpSlot === null) {
      if (frozen(e)) noteClosed(e, `CFBD places it in slot ${slot}`);
      else Object.assign(e.cur, { cfpSlot: slot, pointValue: getSlotPointValue(slot) });
    }
    applyApi(e, api, homeId, awayId, gameDate);
  }

  // Bowls. An unslotted CFP-named row is never matched to one.
  const bowlRow = (g: NewGame) => !(g.name !== null && CFP_NAME.test(g.name));
  for (const { api, homeId, awayId, gameDate, slot } of usable) {
    if (slot !== null) continue;
    if (api.notes != null && CFP_NAME.test(api.notes)) {
      warnings.push(
        bracket
          ? `${matchup(api)} (${api.notes}) fits no slot of the ${season} bracket; skipped.`
          : `${matchup(api)} (${api.notes}) waits: config/seasons/${season}.ts has no bracket yet.`
      );
      continue;
    }
    const e =
      unslotted((g) => bowlRow(g) && hasTeams(g, homeId, awayId)) ??
      unslotted((g) => bowlRow(g) && sameNameAndKickoff(api.notes, gameDate)(g));
    if (!e) {
      if (!insert) {
        warnings.push(`${api.notes ?? matchup(api)} (${matchup(api)}) is not in the database; run Ingest Games to add it.`);
        continue;
      }
      const cur: NewGame = {
        season, name: api.notes ?? null, gameDate, homeTeamId: null, awayTeamId: null, winningTeamId: null,
        homeTeamScore: null, awayTeamScore: null, isComplete: false, cfpSlot: null, pointValue: getSlotPointValue(null)
      };
      const created: Entry = { orig: null, cur, fromApi: true, claimed: true };
      entries.push(created);
      applyApi(created, api, homeId, awayId, gameDate);
      continue;
    }
    e.claimed = true;
    e.fromApi = true;
    applyApi(e, api, homeId, awayId, gameDate);
  }

  // Every slot gets a row, so values and kickoffs exist before CFBD lists the game.
  if (insert && bracket) {
    for (const s of [...bracket].sort((a, b) => a.slot - b.slot)) {
      if (slotEntry(s.slot)) continue;
      const team = (i: 0 | 1) => {
        const entrant = s.entrants[i];
        return "team" in entrant ? (teamIds.get(entrant.team) ?? null) : null;
      };
      entries.push({
        orig: null,
        cur: {
          season, name: s.name, gameDate: new Date(s.kickoff), homeTeamId: team(0), awayTeamId: team(1),
          winningTeamId: null, homeTeamScore: null, awayTeamScore: null, isComplete: false,
          cfpSlot: s.slot, pointValue: getSlotPointValue(s.slot)
        },
        fromApi: false,
        claimed: false
      });
    }
  }

  // Slots CFBD did not list: teams follow from complete games only.
  const matchups = derived();
  for (const e of entries) {
    const g = e.cur;
    if (g.cfpSlot === null || g.isComplete || e.fromApi || !matchups[g.cfpSlot]) continue;
    const [home, away] = matchups[g.cfpSlot];
    const known = [home, away].filter((t) => t !== null);
    if (known.every((t) => t === g.homeTeamId || t === g.awayTeamId)) continue;
    g.homeTeamId = home;
    g.awayTeamId = away;
  }

  if (entries.some((e) => e.cur.cfpSlot !== null)) {
    for (const e of entries) {
      if (e.cur.cfpSlot === null && !e.claimed && e.cur.name !== null && CFP_NAME.test(e.cur.name)) {
        warnings.push(`${label(e.cur)} is a CFP game without a slot; left as is. Delete it if it repeats a slotted game.`);
      }
    }
  }
  for (const [e, notes] of closedNotes) {
    warnings.push(`${label(e.cur)}: season ${season} is closed, so it was left as is (${notes.join("; ")}).`);
  }

  const updates: GameSyncPlan["updates"] = [];
  const inserts: NewGame[] = [];
  for (const { orig, cur } of entries) {
    if (!orig) {
      inserts.push(cur);
      continue;
    }
    const set: Partial<SyncGame> = {};
    for (const key of FIELDS) if (!same(cur[key], orig[key])) Object.assign(set, { [key]: cur[key] });
    if (Object.keys(set).length > 0) updates.push({ id: orig.id, set });
  }
  const existing = entries.filter((e) => e.orig).length;
  return { inserts, updates, unchanged: existing - updates.length, warnings };
}
