import type { CfpRound } from "@/lib/cfp";

export type ReceiptBowl = { kickoff: Date; name: string | null; pick: string; opponent: string };
export type ReceiptRound = { round: CfpRound; picks: string[] }; // picks in slot order
export type ReceiptInput = {
  playerName: string;
  season: number;
  submittedAt: Date;
  bowls: ReceiptBowl[];
  rounds: ReceiptRound[];
  champion: string | null;
  tiebreaker: number;
};
export type ReceiptEmail = { subject: string; text: string; html: string };

const SITE = "https://georgesfootballpool.com";
const FINAL_LINE = "Your picks are final. Keep this email as your receipt.";
const ROUND_LABEL: Record<CfpRound, string> = {
  first: "First round",
  quarterfinal: "Quarterfinals",
  semifinal: "Semifinals",
  championship: "Championship"
};
const ZONE = "America/New_York";
const longDate = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, month: "short", day: "numeric", year: "numeric" });
const shortDate = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, month: "short", day: "numeric" });
const clock = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit" });

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// The championship pick is shown as "Champion:", so it is not listed as a round.
const listedRounds = (rounds: ReceiptRound[]) => rounds.filter((r) => r.round !== "championship" && r.picks.length > 0);

export function buildPickReceipt(input: ReceiptInput): ReceiptEmail {
  const { playerName, season, submittedAt, champion, tiebreaker } = input;
  const subject = `Your ${season} picks — George's Football Pool`;
  const when = `${longDate.format(submittedAt)} at ${clock.format(submittedAt)} ET`;
  const link = `${SITE}/picks?year=${season}`;
  const bowls = [...input.bowls]
    .sort((a, b) => a.kickoff.getTime() - b.kickoff.getTime())
    .map((b) => ({ date: shortDate.format(b.kickoff), name: b.name ?? "Bowl game", pick: b.pick, opponent: b.opponent }));
  const rounds = listedRounds(input.rounds);
  const hasPlayoff = rounds.length > 0 || champion !== null;
  const intro = `Hi ${playerName}, here are the picks you submitted on ${when}.`;
  const tiebreakerLine = `Championship total points: ${tiebreaker}`;

  const text = [
    intro,
    FINAL_LINE,
    "",
    "BOWLS",
    ...bowls.map((b) => `  ${b.date}  ${b.name} — ${b.pick} (vs ${b.opponent})`),
    ...(hasPlayoff
      ? [
          "",
          "COLLEGE FOOTBALL PLAYOFF",
          ...rounds.map((r) => `  ${ROUND_LABEL[r.round]}: ${r.picks.join(", ")}`),
          ...(champion ? [`  Champion: ${champion}`] : [])
        ]
      : []),
    "",
    `TIEBREAKER  ${tiebreakerLine}`,
    "",
    `View your picks: ${link}`
  ].join("\n");

  const e = escapeHtml;
  const ink = "#111827"; // site tokens: --ink, --ink-muted, --goldenrod
  const ballpoint = "#1E3FAE";
  const muted = "#4B5563";
  const goldenrod = "#F4C542";
  const rule = "#E5E7EB";
  const font = "'Instrument Sans', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
  const heading = (label: string) =>
    `<h2 style="margin:28px 0 6px;font-size:17px;line-height:1.3;color:${ink};font-weight:700;">${e(label)}</h2>`;
  const row = (left: string, right: string) =>
    `<tr><td style="padding:8px 12px 8px 0;border-top:1px solid ${rule};color:${muted};font-size:14px;white-space:nowrap;vertical-align:top;">${left}</td>` +
    `<td style="padding:8px 0;border-top:1px solid ${rule};font-size:15px;color:${ink};">${right}</td></tr>`;
  const table = (rows: string[]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${rows.join("")}</table>`;

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(subject)}</title></head>
<body style="margin:0;padding:0;background:#F3F4F6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F4F6;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid ${rule};border-radius:12px;">
<tr><td style="padding:28px 24px;font-family:${font};color:${ink};">
<p style="margin:0 0 4px;font-size:13px;color:${muted};">George's Football Pool</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:${ink};">Your ${season} picks</h1>
<p style="margin:0 0 8px;font-size:15px;line-height:1.5;">${e(intro)}</p>
<p style="margin:0;font-size:15px;line-height:1.5;font-weight:600;color:${ballpoint};">${e(FINAL_LINE)}</p>
${heading("Bowls")}
${table(bowls.map((b) => row(e(b.date), `${e(b.name)} — <strong>${e(b.pick)}</strong> <span style="color:${muted};">(vs ${e(b.opponent)})</span>`)))}
${
  hasPlayoff
    ? heading("College Football Playoff") +
      table([
        ...rounds.map((r) => row(e(ROUND_LABEL[r.round]), e(r.picks.join(", ")))),
        ...(champion ? [row("Champion", `<strong style="background:${goldenrod};color:${ink};padding:2px 6px;border-radius:4px;">${e(champion)}</strong>`)] : [])
      ])
    : ""
}
${heading("Tiebreaker")}
${table([row("Championship total points", `<strong>${tiebreaker}</strong>`)])}
<p style="margin:28px 0 0;"><a href="${e(link)}" style="display:inline-block;background:${ballpoint};color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;padding:12px 18px;border-radius:8px;">View your picks</a></p>
<p style="margin:12px 0 0;font-size:12px;color:${muted};">${e(link)}</p>
</td></tr></table>
</td></tr></table>
</body></html>`;

  return { subject, text, html };
}
