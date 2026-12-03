// Plans a picks CSV upload as an upsert: nothing here touches the database.
// The caller writes `players` and shows `report`. A bad file throws
// PicksImportError (nothing written); a bad row skips that player only.
// All or nothing per player: a row must have every bowl, the whole bracket and the score, or the
// player is skipped and the missing picks are named. A complete row becomes a submitted sheet.
// A sheet submitted on the site is final and is never replaced; a draft is.
import type { PicksImportReport } from "@/lib/admin-report";
import { resolveMatchups, type BracketSlot } from "@/lib/cfp";
import { normalizePlayerName, playerNameKey } from "@/lib/players";

export class PicksImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PicksImportError";
  }
}

type Source = "csv" | "site";
type PlannedPick = { gameId: string; winningTeamId: string; losingTeamId: string };
type PlannedPlayer = { userId: string | null; name: string; score: number; picks: PlannedPick[] };

type Input = {
  season: number;
  bracket: BracketSlot[] | null;
  columns: string[];
  rows: Record<string, string>[];
  teams: { id: string; name: string }[];
  users: { id: string; name: string }[];
  games: { id: string; cfpSlot: number | null; homeTeamId: string | null; awayTeamId: string | null }[];
  picks: { userId: string; gameId: string; winningTeamId: string; source: Source }[];
  scores: { userId: string; score: number; source: Source }[];
  submissions: { userId: string; source: Source }[];
};

const CFP_COLUMN = /^CFP Game (\d+)$/i;
const SCORE_LABEL = "Championship total score";
const slotLabel = (slot: number) => `CFP Game ${slot}`;
const teamKey = (name: string) => name.trim().toLowerCase();

function joinList(items: (string | number)[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function planPicksImport(input: Input): { players: PlannedPlayer[]; report: PicksImportReport } {
  const { bracket, columns, rows } = input;
  const warnings: string[] = [];
  const teamByKey = new Map(input.teams.map((t) => [teamKey(t.name), t]));
  const teamName = new Map(input.teams.map((t) => [t.id, t.name]));
  const nameOf = (id: string) => teamName.get(id) ?? id;

  // --- the file as a whole: any problem here rejects it ---
  if (rows.length === 0) throw new PicksImportError("The file has no rows.");
  const seenColumns = new Set<string>();
  for (const c of columns) {
    const k = c.toLowerCase();
    if (seenColumns.has(k)) throw new PicksImportError(`Column "${c}" appears more than once.`);
    seenColumns.add(k);
  }
  const nameColumn = columns.find((c) => c.toLowerCase() === "name");
  if (!nameColumn) throw new PicksImportError('The file needs a "Name" column.');
  const scoreColumn = columns.find((c) => c.toLowerCase() === "score");

  const bowlColumns: { header: string; gameId: string; label: string; homeId: string; awayId: string }[] = [];
  const cfpColumns = new Map<number, string>();
  const bowlGames = input.games.filter((g) => g.cfpSlot === null);
  for (const c of columns) {
    if (c === nameColumn || c === scoreColumn) continue;
    const cfp = CFP_COLUMN.exec(c);
    if (cfp) {
      cfpColumns.set(Number(cfp[1]), c);
      continue;
    }
    if (!c.includes(" vs ")) {
      warnings.push(`Ignored column "${c}"`);
      continue;
    }
    const parts = c.split(" vs ");
    const sides = parts.length === 2 ? parts.map((p) => teamByKey.get(teamKey(p))) : [];
    if (sides.length !== 2 || !sides[0] || !sides[1]) {
      const bad = parts.find((p) => !teamByKey.has(teamKey(p))) ?? c;
      throw new PicksImportError(`Column "${c}": no team called "${bad.trim()}".`);
    }
    const [a, b] = [sides[0].id, sides[1].id];
    const game = bowlGames.find((g) => (g.homeTeamId === a && g.awayTeamId === b) || (g.homeTeamId === b && g.awayTeamId === a));
    if (!game) throw new PicksImportError(`Column "${c}": no such game in season ${input.season}.`);
    const twin = bowlColumns.find((x) => x.gameId === game.id);
    if (twin) throw new PicksImportError(`Columns "${twin.header}" and "${c}" are the same game.`);
    bowlColumns.push({ header: c, gameId: game.id, label: c, homeId: game.homeTeamId!, awayId: game.awayTeamId! });
  }

  const cfpGameBySlot = new Map<number, string>();
  if (cfpColumns.size > 0) {
    const slots = [...cfpColumns.keys()].sort((a, b) => a - b);
    if (slots.length !== 11 || slots.some((s, i) => s !== i + 1)) {
      throw new PicksImportError(`The file needs all 11 "CFP Game" columns (CFP Game 1 to CFP Game 11) or none, found ${slots.length}.`);
    }
    if (!bracket) throw new PicksImportError(`Season ${input.season} has no bracket yet, so the file cannot have CFP Game columns.`);
    for (const g of input.games) if (g.cfpSlot !== null) cfpGameBySlot.set(g.cfpSlot, g.id);
    if (slots.some((s) => !cfpGameBySlot.has(s))) {
      throw new PicksImportError(`Season ${input.season}'s CFP games do not exist yet. Ingest Games first.`);
    }
    for (const s of bracket) {
      for (const e of s.entrants) {
        if ("team" in e && !teamByKey.has(teamKey(e.team))) {
          throw new PicksImportError(`Team "${e.team}" from the bracket is missing. Ingest Teams first.`);
        }
      }
    }
  }
  if (bowlColumns.length === 0 && cfpColumns.size === 0) throw new PicksImportError("The file has no game columns.");
  if (!scoreColumn) throw new PicksImportError('The file needs a "Score" column: every player must have a championship total score.');

  // --- stored state ---
  const usersByKey = new Map(input.users.map((u) => [playerNameKey(u.name), u]));
  const storedPick = new Map(input.picks.map((p) => [`${p.userId}|${p.gameId}`, p]));
  const storedScore = new Map(input.scores.map((s) => [s.userId, s]));
  const submissionByUser = new Map(input.submissions.map((s) => [s.userId, s]));
  const bowlLabel = (g: Input["games"][number]) =>
    g.homeTeamId && g.awayTeamId ? `${nameOf(g.homeTeamId)} vs ${nameOf(g.awayTeamId)}` : "a game whose teams are not set yet";

  // --- rows: the last row of a name wins, even when it is bad ---
  const rowsByKey = new Map<string, number[]>();
  rows.forEach((row, i) => {
    const key = playerNameKey(row[nameColumn] ?? "");
    if (key) rowsByKey.set(key, [...(rowsByKey.get(key) ?? []), i]);
  });
  for (const idxs of rowsByKey.values()) {
    if (idxs.length > 1) {
      const name = normalizePlayerName(rows[idxs[idxs.length - 1]][nameColumn]);
      warnings.push(`${name} appears in rows ${joinList(idxs.map((i) => i + 2))}: using row ${idxs[idxs.length - 1] + 2}`);
    }
  }

  const players: PlannedPlayer[] = [];
  const skipped: PicksImportReport["skipped"] = [];
  const changed: PicksImportReport["changed"] = [];
  const newPlayers: string[] = [];
  let added = 0;
  let unchanged = 0;
  let blanks = 0;

  rows.forEach((row, i) => {
    const rowNumber = i + 2;
    const name = normalizePlayerName(row[nameColumn] ?? "");
    if (!name) {
      skipped.push({ row: rowNumber, player: "", reason: "Name is blank" });
      return;
    }
    const idxs = rowsByKey.get(playerNameKey(name))!;
    if (idxs[idxs.length - 1] !== i) return;

    const skip = (reason: string) => skipped.push({ row: rowNumber, player: name, reason });
    const cell = (column: string) => {
      const v = (row[column] ?? "").trim();
      if (v === "") blanks++;
      return v;
    };

    // parse the row; the first problem skips the player
    const filePicks: (PlannedPick & { label: string; cfp: boolean })[] = [];
    let score: number | null = null;
    let problem: string | null = null;

    for (const col of bowlColumns) {
      const v = cell(col.header);
      if (!v || problem) continue;
      const team = teamByKey.get(teamKey(v));
      if (!team) problem = `${col.header}: no team called "${v}"`;
      else if (team.id !== col.homeId && team.id !== col.awayId) problem = `${col.header}: ${team.name} is not in this game`;
      else filePicks.push({ gameId: col.gameId, winningTeamId: team.id, losingTeamId: team.id === col.homeId ? col.awayId : col.homeId, label: col.label, cfp: false });
    }

    if (cfpColumns.size > 0 && bracket) {
      const values = [...Array(11)].map((_, s) => cell(cfpColumns.get(s + 1)!));
      const filled = values.filter((v) => v !== "").length;
      if (filled > 0 && filled < 11 && !problem) {
        const first = values.findIndex((v) => v === "") + 1;
        problem = `${slotLabel(first)} is blank: a bracket must be filled in whole`;
      } else if (filled === 11 && !problem) {
        const winners: Record<number, string> = {};
        for (let slot = 1; slot <= 11 && !problem; slot++) {
          const team = teamByKey.get(teamKey(values[slot - 1]));
          if (!team) {
            problem = `${slotLabel(slot)}: no team called "${values[slot - 1]}"`;
            break;
          }
          const [a, b] = resolveMatchups(bracket, winners)[slot];
          const sides = [a, b].map((t) => (t === null ? null : teamByKey.get(teamKey(t)) ?? null));
          if (!sides[0] || !sides[1] || (team.id !== sides[0].id && team.id !== sides[1].id)) {
            problem = `${slotLabel(slot)}: ${team.name} cannot win this game in the player's own bracket`;
            break;
          }
          winners[slot] = team.name;
          filePicks.push({ gameId: cfpGameBySlot.get(slot)!, winningTeamId: team.id, losingTeamId: team.id === sides[0].id ? sides[1].id : sides[0].id, label: slotLabel(slot), cfp: true });
        }
      }
    }

    if (scoreColumn) {
      const v = cell(scoreColumn);
      if (v && !problem) {
        if (/^\d{1,3}$/.test(v) && Number(v) <= 200) score = Number(v);
        else problem = `Score "${v}" is not a whole number from 0 to 200`;
      }
    }

    if (problem) return skip(problem);
    if (filePicks.length === 0 && score === null) return skip("No picks or score in this row");

    // all or nothing: name every missing pick
    const missing: string[] = [];
    for (const g of bowlGames) if (!filePicks.some((p) => p.gameId === g.id)) missing.push(bowlLabel(g));
    if (bracket) {
      const cfpMissing = [...Array(11)].map((_, k) => k + 1).filter((slot) => !filePicks.some((p) => p.cfp && p.label === slotLabel(slot)));
      if (cfpMissing.length === 11) missing.push("the whole CFP bracket");
      else missing.push(...cfpMissing.map(slotLabel));
    }
    if (score === null) missing.push("the championship total score");
    if (missing.length > 0) {
      const shown = missing.slice(0, 6);
      return skip(`Incomplete, not imported. Missing ${joinList(shown)}${missing.length > shown.length ? ` and ${missing.length - shown.length} more` : ""}. A player needs every pick before they are entered.`);
    }

    // compare with what is stored
    const user = usersByKey.get(playerNameKey(name)) ?? null;
    const userId = user?.id ?? null;
    if (!user) newPlayers.push(name);
    const who = user?.name ?? name;
    if (userId && submissionByUser.get(userId)?.source === "site") {
      return skip("Already submitted on the site. Submitted picks are final, so the file's picks were not used.");
    }
    const stored = (gameId: string) => (userId ? storedPick.get(`${userId}|${gameId}`) : undefined);

    const planned: PlannedPick[] = [];
    for (const p of filePicks) {
      const st = stored(p.gameId);
      planned.push({ gameId: p.gameId, winningTeamId: p.winningTeamId, losingTeamId: p.losingTeamId });
      if (!st) added++;
      else if (st.winningTeamId === p.winningTeamId) unchanged++;
      else changed.push({ player: who, game: p.label, from: nameOf(st.winningTeamId), to: nameOf(p.winningTeamId) });
    }
    const st = userId ? storedScore.get(userId) : undefined;
    if (st && st.score !== score) changed.push({ player: who, game: SCORE_LABEL, from: String(st.score), to: String(score!) });

    players.push({ userId, name: who, score: score!, picks: planned });
  });

  if (blanks > 0) warnings.push(`${blanks} blank cells ignored`);

  const inFile = new Set(rowsByKey.keys());
  const withPicks = new Set(input.submissions.map((p) => p.userId));
  const notInFile = input.users
    .filter((u) => withPicks.has(u.id) && !inFile.has(playerNameKey(u.name)))
    .map((u) => u.name)
    .sort((a, b) => a.localeCompare(b));

  const message =
    `${players.length} players imported: ${added} picks added, ${changed.length} changed, ${unchanged} unchanged` +
    (skipped.length > 0 ? `, ${skipped.length} rows skipped` : "");

  return {
    players,
    report: { message, warnings, players: players.length, newPlayers, added, unchanged, changed, skipped, notInFile }
  };
}
