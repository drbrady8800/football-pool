import { resolveMatchups, type CfpSlot } from "@/lib/cfp";
import { actualSlotWinners } from "@/lib/reach";
import type { Scenario } from "@/lib/scenario";
import { computeStandings, getChampionshipTotal, getEliminatedTeamIds, getTiebreakResults, hiddenUserIds, type ScoringGame, type SeasonScoringData } from "@/lib/scoring";

export type CompareRow = {
  gameId: string;
  status: "pending" | "final";
  pointValue: number;
  winningTeamId: string | null;
  picks: Record<string, string | null>; // null = no pick
  differs: boolean;
  out: string[]; // players whose pick for a game still to play is already knocked out
};
export type Outlook = "ahead" | "can-pass" | "can-tie" | "out-of-reach";
export type PassPlan = {
  opponentId: string;
  gap: number; // their points minus mine, now
  bestSwing: number;
  outlook: Outlook;
  needed: { gameId: string; teamId: string; pointValue: number }[];
  needsTiebreak: boolean;
  scenario: Scenario; // needed games plus the feeder games that bring my team there
};

const time = (g: ScoringGame) => new Date(g.gameDate).getTime();

export function compareRows(data: SeasonScoringData, userIds: string[]): CompareRow[] {
  const pickOf = new Map(data.picks.map((p) => [`${p.userId}:${p.gameId}`, p.winningTeamId]));
  const rows: { row: CompareRow; at: number }[] = [];
  const eliminated = new Set(getEliminatedTeamIds(data.games));
  for (const g of data.games) {
    const picks = Object.fromEntries(userIds.map((u) => [u, pickOf.get(`${u}:${g.id}`) ?? null]));
    const values = Object.values(picks);
    if (values.every((v) => v === null)) continue;
    rows.push({
      at: time(g),
      row: {
        gameId: g.id,
        status: g.isComplete ? "final" : "pending",
        pointValue: g.pointValue,
        winningTeamId: g.winningTeamId,
        picks,
        differs: new Set(values).size > 1,
        out: g.isComplete ? [] : userIds.filter((u) => picks[u] !== null && eliminated.has(picks[u]!))
      }
    });
  }
  const order = (r: CompareRow) => (r.status === "pending" ? 0 : 1);
  return rows.sort((a, b) => order(a.row) - order(b.row) || a.at - b.at).map((x) => x.row);
}

export type CompareGroups = { undecided: CompareRow[]; decided: CompareRow[]; agreed: CompareRow[] };

// Differences first: still to play, then finished, each with the most points first (then by date).
// Games everyone picked the same way go last, in the compareRows order.
export function groupRows(rows: CompareRow[]): CompareGroups {
  const byPoints = (list: CompareRow[]) => list.toSorted((a, b) => b.pointValue - a.pointValue);
  return {
    undecided: byPoints(rows.filter((r) => r.differs && r.status === "pending")),
    decided: byPoints(rows.filter((r) => r.differs && r.status === "final")),
    agreed: rows.filter((r) => !r.differs)
  };
}

// The players whose pick won a finished game.
export function gainers(row: CompareRow): string[] {
  if (row.status !== "final" || row.winningTeamId === null) return [];
  return Object.keys(row.picks).filter((u) => row.picks[u] === row.winningTeamId);
}

export type Overlap = {
  games: number; // games either of the two picked
  agree: number;
  differ: number;
  undecided: number; // differences still to play
  atStake: number; // their points
  decided: number; // finished differences
  gained: { me: number; them: number }; // points each won on the finished differences
};

export function overlap(rows: CompareRow[], meId: string, otherId: string): Overlap {
  const o: Overlap = { games: 0, agree: 0, differ: 0, undecided: 0, atStake: 0, decided: 0, gained: { me: 0, them: 0 } };
  for (const r of rows) {
    const mine = r.picks[meId] ?? null;
    const theirs = r.picks[otherId] ?? null;
    if (mine === null && theirs === null) continue;
    o.games++;
    if (mine === theirs) {
      o.agree++;
      continue;
    }
    o.differ++;
    if (r.status === "pending") {
      o.undecided++;
      o.atStake += r.pointValue;
    } else {
      o.decided++;
      if (r.winningTeamId !== null && mine === r.winningTeamId) o.gained.me += r.pointValue;
      if (r.winningTeamId !== null && theirs === r.winningTeamId) o.gained.them += r.pointValue;
    }
  }
  return o;
}

type Completion = { winners: Record<number, string>; value: number; mine: number[] };

export function passPlan(data: SeasonScoringData, meId: string, opponentId: string): PassPlan | null {
  if (meId === opponentId) return null;
  const standings = computeStandings(data);
  const points = (id: string) => standings.find((s) => s.userId === id)?.points ?? 0;
  const gap = points(opponentId) - points(meId);

  const pickOf = new Map(data.picks.map((p) => [`${p.userId}:${p.gameId}`, p.winningTeamId]));
  const swing = (g: ScoringGame, winner: string) => {
    const mine = pickOf.get(`${meId}:${g.id}`) === winner ? g.pointValue : 0;
    const theirs = pickOf.get(`${opponentId}:${g.id}`) === winner ? g.pointValue : 0;
    return mine - theirs;
  };

  const pending = data.games.filter((g) => !g.isComplete);
  const bracket = data.bracket ?? null;
  const slotted = bracket ? pending.filter((g) => g.cfpSlot !== null).sort((a, b) => a.cfpSlot! - b.cfpSlot!) : [];
  const bowls = pending.filter((g) => !slotted.includes(g));

  // Bowls are independent: the best winner for each.
  const bowlChoices: { game: ScoringGame; teamId: string; value: number }[] = [];
  const eliminated = getEliminatedTeamIds(data.games);
  for (const g of bowls) {
    let best: { teamId: string; value: number } | null = null;
    const teams: (string | null)[] = [g.homeTeamId, g.awayTeamId];
    // Teams not known yet (a playoff game with no bracket): consider each player's pick that is not out.
    if (teams.includes(null)) {
      for (const u of [meId, opponentId]) {
        const t = pickOf.get(`${u}:${g.id}`);
        if (t !== undefined && !eliminated.includes(t)) teams.push(t);
      }
    }
    for (const t of new Set(teams)) {
      if (t === null) continue;
      const value = swing(g, t);
      if (best === null || value > best.value) best = { teamId: t, value };
    }
    if (best) bowlChoices.push({ game: g, ...best });
  }

  // Playoff slots: every consistent way to finish, the best by swing, then fewest of my winners, then lowest slots.
  const slotGame = new Map(slotted.map((g) => [g.cfpSlot!, g]));
  const actual = actualSlotWinners(data.games);
  let best: Completion = { winners: {}, value: 0, mine: [] };
  let hasBest = false;
  const better = (a: Completion, b: Completion) => {
    if (a.value !== b.value) return a.value > b.value;
    if (a.mine.length !== b.mine.length) return a.mine.length < b.mine.length;
    for (let i = 0; i < a.mine.length; i++) if (a.mine[i] !== b.mine[i]) return a.mine[i] < b.mine[i];
    return false;
  };
  const walk = (i: number, chosen: Record<number, string>, value: number, mine: number[]) => {
    if (i === slotted.length) {
      const c = { winners: { ...chosen }, value, mine };
      if (!hasBest || better(c, best)) {
        best = c;
        hasBest = true;
      }
      return;
    }
    const g = slotted[i];
    const sides = resolveMatchups(bracket!, { ...actual, ...chosen })[g.cfpSlot as CfpSlot];
    const teams = sides.filter((t): t is string => t !== null);
    if (teams.length === 0) return walk(i + 1, chosen, value, mine);
    for (const t of teams) {
      chosen[g.cfpSlot!] = t;
      const mineWins = pickOf.get(`${meId}:${g.id}`) === t;
      walk(i + 1, chosen, value + swing(g, t), mineWins ? [...mine, g.cfpSlot!] : mine);
      delete chosen[g.cfpSlot!];
    }
  };
  walk(0, {}, 0, []);

  // The tiebreaker: the best final total for me, only while it is unknown.
  let tiebreakSwing = 0;
  if (getChampionshipTotal(data.games) === null && data.scorePredictions.length > 0) {
    const hidden = hiddenUserIds(data.users);
    tiebreakSwing = -Infinity;
    for (let total = 0; total <= 200; total++) {
      const r = getTiebreakResults(data.scorePredictions, total, hidden);
      tiebreakSwing = Math.max(tiebreakSwing, (r[meId]?.points ?? 0) - (r[opponentId]?.points ?? 0));
    }
  }

  const gamesSwing = bowlChoices.reduce((sum, c) => sum + c.value, 0) + best.value;
  const bestSwing = gamesSwing + tiebreakSwing;
  const outlook: Outlook = gap < 0 ? "ahead" : bestSwing > gap ? "can-pass" : bestSwing === gap ? "can-tie" : "out-of-reach";

  const empty: Scenario = { winners: {}, finalScore: null };
  if (outlook === "ahead" || outlook === "out-of-reach") {
    return { opponentId, gap, bestSwing, outlook, needed: [], needsTiebreak: false, scenario: empty };
  }

  // Games where my pick wins and theirs does not, biggest first.
  const candidates: { gameId: string; teamId: string; pointValue: number; at: number; slot: number | null }[] = [];
  for (const c of bowlChoices) {
    if (pickOf.get(`${meId}:${c.game.id}`) === c.teamId && pickOf.get(`${opponentId}:${c.game.id}`) !== c.teamId) {
      candidates.push({ gameId: c.game.id, teamId: c.teamId, pointValue: c.game.pointValue, at: time(c.game), slot: null });
    }
  }
  for (const [slot, teamId] of Object.entries(best.winners)) {
    const g = slotGame.get(Number(slot))!;
    if (pickOf.get(`${meId}:${g.id}`) === teamId && pickOf.get(`${opponentId}:${g.id}`) !== teamId) {
      candidates.push({ gameId: g.id, teamId, pointValue: g.pointValue, at: time(g), slot: Number(slot) });
    }
  }
  candidates.sort((a, b) => b.pointValue - a.pointValue || a.at - b.at);
  const enough = (net: number) => (outlook === "can-pass" ? net > gap : net >= gap);
  const forcedTiebreak = Math.min(tiebreakSwing, 0);
  const gameById = new Map(data.games.map((g) => [g.id, g]));

  // The scenario for a set of needed games: those plus the feeder games that bring my team there.
  const scenarioFor = (list: typeof candidates) => {
    const winners: Record<string, string> = {};
    for (const n of list) winners[n.gameId] = n.teamId;
    const addFeeders = (slot: number, team: string) => {
      const s = bracket?.find((x) => x.slot === slot);
      for (const e of s?.entrants ?? []) {
        if (!("winnerOf" in e)) continue;
        const feeder = slotGame.get(e.winnerOf);
        if (feeder && best.winners[e.winnerOf] === team) {
          winners[feeder.id] = team;
          addFeeders(e.winnerOf, team);
        }
      }
    };
    for (const n of list) if (n.slot !== null) addFeeders(n.slot, n.teamId);
    // The real net: every game in the scenario, unavoidable losses included, plus a forced tiebreak loss.
    const net = Object.entries(winners).reduce((sum, [id, team]) => sum + swing(gameById.get(id)!, team), 0) + forcedTiebreak;
    return { winners, net };
  };

  const chosen: typeof candidates = [];
  let plan = scenarioFor(chosen);
  for (const c of candidates) {
    if (enough(plan.net)) break;
    chosen.push(c);
    plan = scenarioFor(chosen);
  }
  const needsTiebreak = !enough(plan.net);
  // Feeder games that are also my gains are needed too.
  const needed = candidates.filter((c) => plan.winners[c.gameId] !== undefined);
  const winners = plan.winners;

  return {
    opponentId,
    gap,
    bestSwing,
    outlook,
    needed: needed.map(({ gameId, teamId, pointValue }) => ({ gameId, teamId, pointValue })),
    needsTiebreak,
    scenario: { winners, finalScore: null }
  };
}
