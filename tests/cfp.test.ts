import test from "node:test";
import assert from "node:assert/strict";
import * as cfp from "@/lib/cfp";
import { getSeasonConfig, seasonConfigs } from "@/config/seasons";

const b = (y: number) => getSeasonConfig(y)!.bracket!;

test("every committed season config is valid, and 2026 has no bracket yet or a valid one", () => {
  for (const c of seasonConfigs) assert.deepEqual(cfp.validateSeasonConfig(c), [], String(c.season));
  assert.equal(getSeasonConfig(1999), null);
});

test("point value and round follow the slot", () => {
  assert.deepEqual([null, 1, 4, 5, 8, 9, 10, 11].map(cfp.getSlotPointValue), [1, 1, 1, 2, 2, 3, 3, 4]);
  assert.deepEqual([4, 5, 9, 11].map(cfp.getRound), ["first", "quarterfinal", "semifinal", "championship"]);
});

test("byes", () => {
  assert.deepEqual(cfp.getByeTeams(b(2024)), ["Boise State", "Arizona State", "Oregon", "Georgia"]);
  assert.deepEqual(cfp.getByeTeams(b(2025)), ["Ohio State", "Texas Tech", "Indiana", "Georgia"]);
});

test("two bracket teams can meet in exactly one slot, in either order", () => {
  const s = (x: string, y: string) => cfp.slotForMatchup(b(2025), x, y);
  assert.deepEqual([s("Alabama", "Oklahoma"), s("Miami", "Ohio State"), s("Ole Miss", "Miami"),
    s("Indiana", "Oregon"), s("Miami", "Indiana")], [1, 5, 9, 10, 11]);
  assert.deepEqual([s("Miami", "Duke"), s("Duke", "Navy"), s("Miami", "Miami")], [null, null, null]);
});

test("matchups fill only from known winners", () => {
  const m = cfp.resolveMatchups(b(2025), { 1: "Alabama", 2: "Miami", 5: "Miami" });
  assert.deepEqual([m[1], m[5], m[7], m[8], m[9], m[11]],
    [["Oklahoma", "Alabama"], ["Ohio State", "Miami"], ["Indiana", "Alabama"], ["Georgia", null], ["Miami", null], [null, null]]);
});

const broken = (edit: (c: cfp.SeasonConfig) => void) => {
  const c = structuredClone(getSeasonConfig(2025)!);
  edit(c);
  return cfp.validateSeasonConfig(c).join("; ");
};
test("validation names the slot or team that is wrong", () => {
  assert.match(broken((c) => { c.bracket!.pop(); }), /11 slots/);
  assert.match(broken((c) => { c.bracket![8].entrants[0] = { winnerOf: 6 }; }), /slot 6/i);   // feeds two games
  assert.match(broken((c) => { c.bracket![0].entrants[0] = { team: "Oklahma" }; }), /Oklahma/); // not in teams
  assert.match(broken((c) => { c.bracket![1].entrants[0] = { team: "Oklahoma" }; }), /Oklahoma/); // in two slots
  assert.match(broken((c) => { c.bracket![3].kickoff = "Dec 20"; }), /slot 4/i);
  assert.match(broken((c) => { c.teams.push("Duke"); }), /Duke/);                                // listed twice
});

test("seed validation: 1-12 once, on bracket teams, in CFP pairings", () => {
  const base = seasonConfigs.find((c) => c.season === 2025)!;
  const errs = (seeds: Record<string, number> | undefined) => cfp.validateSeasonConfig({ ...base, seeds }).join("; ");
  assert.match(errs(undefined), /seeds are missing/);
  assert.match(errs({ ...base.seeds!, Alabama: 8 }), /both/);
  assert.match(errs({ ...base.seeds!, Alabama: 13 }), /1 to 12/);
  assert.match(errs({ ...base.seeds!, Oklahoma: 9, Alabama: 8, Miami: 10 }), /^$/);
  assert.match(errs({ ...base.seeds!, Oklahoma: 5, Oregon: 8 }), /not 8v9|must meet/);
  const { Alabama: _a, ...rest } = base.seeds!;
  assert.match(errs(rest), /no seed/);
});
