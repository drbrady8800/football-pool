import test from "node:test";
import assert from "node:assert/strict";
import { buildPickReceipt, type ReceiptInput } from "@/lib/email/receipt";

const input = (o: Partial<ReceiptInput> = {}): ReceiptInput => ({
  playerName: "Curtis",
  season: 2026,
  submittedAt: new Date("2026-12-10T01:14:00Z"),
  bowls: [
    { kickoff: new Date("2026-12-16T19:00:00Z"), name: "Boca Raton Bowl", pick: "James Madison", opponent: "Western Ky" },
    { kickoff: new Date("2026-12-13T19:00:00Z"), name: "Cure Bowl", pick: "Ohio", opponent: "Jacksonville St" }
  ],
  rounds: [
    { round: "first", picks: ["Oregon", "Penn St", "Texas", "Notre Dame"] },
    { round: "quarterfinal", picks: ["Oregon", "Texas", "Ohio St", "Georgia"] },
    { round: "semifinal", picks: ["Ohio St", "Oregon"] },
    { round: "championship", picks: ["Ohio St"] }
  ],
  champion: "Ohio St",
  tiebreaker: 52,
  ...o
});

test("subject and the fixed receipt lines", () => {
  const r = buildPickReceipt(input());
  assert.equal(r.subject, "Your 2026 picks — George's Football Pool");
  assert.ok(r.text.includes("Your picks are final. Keep this email as your receipt."));
  assert.ok(r.text.includes("Championship total points: 52"));
  assert.ok(r.text.includes("Champion: Ohio St"));
  assert.ok(r.text.includes("https://georgesfootballpool.com/picks?year=2026"));
  assert.ok(r.html.includes("https://georgesfootballpool.com/picks?year=2026"));
});

test("bowls come out in kickoff order with the opponent", () => {
  const { text } = buildPickReceipt(input());
  assert.ok(text.indexOf("Cure Bowl") < text.indexOf("Boca Raton Bowl"));
  assert.ok(text.includes("Ohio (vs Jacksonville St)"));
});

test("submitted time is shown in US Eastern", () => {
  const { text } = buildPickReceipt(input({ submittedAt: new Date("2026-12-10T04:30:00Z") }));
  assert.ok(text.includes("Dec 9, 2026"));
  assert.ok(text.includes("11:30 PM ET"));
});

test("a bowl with no name falls back", () => {
  const { text } = buildPickReceipt(input({ bowls: [{ kickoff: new Date("2026-12-13T19:00:00Z"), name: null, pick: "Ohio", opponent: "Toledo" }] }));
  assert.ok(text.includes("Bowl game"));
  assert.ok(!text.includes("null"));
});

test("html escapes names", () => {
  const { html } = buildPickReceipt(input({ playerName: "A <b>&</b>" }));
  assert.ok(html.includes("A &lt;b&gt;&amp;&lt;/b&gt;"));
  assert.ok(!html.includes("<b>&</b>"));
});

test("round labels; no playoff section without a bracket", () => {
  const { text } = buildPickReceipt(input());
  for (const label of ["First round", "Quarterfinals", "Semifinals"]) assert.ok(text.includes(label), label);
  const none = buildPickReceipt(input({ rounds: [], champion: null })).text;
  assert.ok(!none.includes("COLLEGE FOOTBALL PLAYOFF"));
});
