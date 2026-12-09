import type { CfpRound } from "@/lib/cfp";
import { STICKER_PNG_BASE64 } from "@/lib/email/sticker-images";

export type ReceiptTeam = { name: string; abbreviation: string | null; logo: string | null; seed?: number | null }; // seed: playoff teams only
export type ReceiptPick = { pick: ReceiptTeam; opponent: ReceiptTeam };
export type ReceiptBowl = ReceiptPick & { kickoff: Date; name: string | null };
export type ReceiptRound = { round: CfpRound; picks: ReceiptPick[] }; // picks in slot order
export type ReceiptInput = {
  playerName: string;
  season: number;
  submittedAt: Date;
  bowls: ReceiptBowl[];
  rounds: ReceiptRound[];
  champion: ReceiptPick | null; // the title game pick: champion over finalist
  tiebreaker: number | null; // null when no tiebreaker was entered (some CSV sheets)
  fromCsv?: boolean; // the sheet came from an imported CSV, so its date is the import, not the player's submit
};
export type InlineImage = { filename: string; content: string; contentId: string }; // content is base64
export type ReceiptEmail = { subject: string; text: string; html: string; attachments: InlineImage[] };

const SITE = "https://georgesfootballpool.com";
const ROUND_LABEL: Record<CfpRound, string> = {
  first: "First round",
  quarterfinal: "Quarterfinals",
  semifinal: "Semifinals",
  championship: "Championship"
};
const ZONE = "America/New_York";
const longDate = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, month: "short", day: "numeric", year: "numeric" });
const clock = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit" });

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
// Logo hosts serve both schemes; mail clients block http images.
// Relative logos (the site's placeholder) can't load in a mail client, so they get the initials circle.
const logoSrc = (t: ReceiptTeam) => (t.logo && /^https?:\/\//.test(t.logo) ? t.logo.replace(/^http:\/\//, "https://") : null);

// The championship pick is shown in the champion banner, so it is not listed as a round.
const listedRounds = (rounds: ReceiptRound[]) => rounds.filter((r) => r.round !== "championship" && r.picks.length > 0);

export function buildPickReceipt(input: ReceiptInput): ReceiptEmail {
  const { playerName, season, submittedAt, champion, tiebreaker, fromCsv } = input;
  const subject = `Your ${season} picks — George's Football Pool`;
  const when = `${longDate.format(submittedAt)} at ${clock.format(submittedAt)} ET`;
  const link = `${SITE}/picks?year=${season}`;
  // Bowls are listed in kickoff order, as on the site.
  const bowls = [...input.bowls].sort((a, b) => a.kickoff.getTime() - b.kickoff.getTime());
  const rounds = listedRounds(input.rounds);
  const hasPlayoff = rounds.length > 0 || champion !== null;
  const intro = fromCsv ? `Hi ${playerName}, here are the picks we have on file for you.` : `Hi ${playerName}, here are the picks you submitted on ${when}.`;
  const tiebreakerLine = tiebreaker === null ? "Tiebreaker: not entered" : `Tiebreaker: ${tiebreaker} total points in the title game`;
  const over = (p: ReceiptPick) => `${p.pick.name} over ${p.opponent.name}`;

  const text = [
    intro,
    "",
    ...(champion ? [`Champion: ${over(champion)}`] : []),
    tiebreakerLine,
    ...(hasPlayoff
      ? ["", "COLLEGE FOOTBALL PLAYOFF", ...rounds.flatMap((r) => [`  ${ROUND_LABEL[r.round]}`, ...r.picks.map((p) => `    ${over(p)}`)])]
      : []),
    "",
    "BOWL GAMES",
    ...bowls.map((b) => `  ${over(b)}`),
    "",
    `View your picks: ${link}`
  ].join("\n");

  // Same look as the site's submit dialog: site tokens, team logos, die-cut stickers (PNG copies in /public/email).
  const e = escapeHtml;
  const ink = "#111827";
  const ballpoint = "#1E3FAE";
  const muted = "#4B5563";
  const goldenrod = "#F4C542";
  const goldWash = "#FEF8E3"; // goldenrod at 15% on white
  const rule = "#E5E7EB";
  const font = "'Instrument Sans', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
  // Stickers travel inside the email (cid:), so they show even before or without the website.
  const usedStickers = new Set<"trophy" | "star" | "bowl">();
  const sticker = (name: "trophy" | "star" | "bowl", size: number) => {
    usedStickers.add(name);
    return `<img src="cid:sticker-${name}" width="${size}" height="${size}" alt="" style="display:block;border:0;width:${size}px;height:${size}px;">`;
  };
  const logo = (t: ReceiptTeam, size: number, faded = false) => {
    const box = `width:${size}px;height:${size}px;border-radius:50%;border:1px solid ${rule};background:#FFFFFF;`;
    const src = logoSrc(t);
    if (!src) {
      return `<div style="${box}background:${rule};text-align:center;line-height:${size}px;font-size:${Math.round(size / 3)}px;font-weight:700;color:#374151;">${e((t.abbreviation || t.name).slice(0, 3))}</div>`;
    }
    const img = Math.round(size * 0.72);
    const pad = Math.floor((size - img) / 2) - 1;
    return `<div style="${box}${faded ? "opacity:0.7;" : ""}"><img src="${e(src)}" width="${img}" height="${img}" alt="" style="display:block;border:0;margin:${pad}px auto 0;width:${img}px;height:${img}px;object-fit:contain;"></div>`;
  };
  const heading = (label: string, icon: "star" | "bowl") =>
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 4px;"><tr>` +
    `<td style="padding-right:8px;vertical-align:middle;">${sticker(icon, 22)}</td>` +
    `<td style="vertical-align:middle;font-size:18px;line-height:1.3;font-weight:700;color:${ink};">${e(label)}</td></tr></table>`;
  // The seed sticker as an email can draw it: a goldenrod disc with a white edge (no SVG in mail clients).
  const seedBadge = (t: ReceiptTeam, size = 22) =>
    t.seed
      ? `<span style="display:inline-block;min-width:${size}px;height:${size}px;margin-left:6px;padding:0 2px;box-sizing:border-box;border:2px solid #FFFFFF;border-radius:999px;background:${goldenrod};color:${ink};font-size:${Math.round(size * 0.55)}px;line-height:${size - 4}px;font-weight:800;text-align:center;vertical-align:middle;box-shadow:0 1px 2px rgba(17,24,39,0.35);" aria-label="Seed ${t.seed}">${t.seed}</span>`
      : "";
  const row = (p: ReceiptPick, first = false) => {
    const top = first ? "" : `border-top:1px solid ${rule};`;
    return (
      `<tr><td width="40" style="${top}padding:10px 8px 10px 0;vertical-align:middle;">${logo(p.pick, 32)}</td>` +
      `<td style="${top}padding:10px 12px 10px 0;vertical-align:middle;font-size:16px;color:${ink};"><strong>${e(p.pick.name)}</strong>${seedBadge(p.pick)}</td>` +
      `<td width="44%" style="${top}padding:10px 0;vertical-align:middle;font-size:14px;color:${muted};">` +
      `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:6px;color:${muted};font-size:14px;">over</td>` +
      `<td style="padding-right:6px;">${logo(p.opponent, 22, true)}</td><td style="color:${muted};font-size:14px;">${e(p.opponent.name)}${seedBadge(p.opponent, 18)}</td></tr></table></td></tr>`
    );
  };
  const list = (rows: string[]) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${rows.join("")}</table>`;
  const banner =
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;border:1px solid ${goldenrod};border-radius:12px;background:${goldWash};border-collapse:separate;">` +
    (champion
      ? `<tr><td width="76" style="padding:16px 0 16px 16px;vertical-align:middle;">` +
        `<div style="width:64px;height:64px;border-radius:50%;background:#FFFFFF;border:4px solid #FFFFFF;box-shadow:0 2px 0 rgba(17,24,39,0.25);">` +
        (logoSrc(champion.pick)
          ? `<img src="${e(logoSrc(champion.pick)!)}" width="46" height="46" alt="" style="display:block;border:0;margin:9px auto 0;width:46px;height:46px;object-fit:contain;">`
          : `<div style="text-align:center;line-height:64px;font-size:20px;font-weight:700;color:#374151;">${e((champion.pick.abbreviation || champion.pick.name).slice(0, 3))}</div>`) +
        `</div></td>` +
        `<td style="padding:16px;vertical-align:middle;color:${ink};">` +
        `<div style="font-size:14px;color:${muted};">Your champion</div>` +
        `<div style="font-size:26px;line-height:1.2;font-weight:700;">${e(champion.pick.name)}${seedBadge(champion.pick, 26)}</div>` +
        `<div style="font-size:14px;color:${muted};">over ${e(champion.opponent.name)} in the title game</div></td>` +
        `<td width="40" style="padding:12px 12px 0 0;vertical-align:top;">${sticker("trophy", 36)}</td></tr>`
      : "") +
    `<tr><td colspan="3" style="${champion ? `border-top:1px solid ${goldenrod};` : ""}padding:10px 16px;background:#FFFFFF;border-radius:0 0 12px 12px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>` +
    `<td style="font-size:14px;color:${ink};">Tiebreaker: title game points</td>` +
    `<td align="right" style="font-size:26px;font-weight:700;color:${ink};">${tiebreaker ?? "-"}</td></tr></table></td></tr></table>`;

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(subject)}</title></head>
<body style="margin:0;padding:0;background:#F3F4F6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F4F6;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid ${rule};border-radius:12px;">
<tr><td style="padding:28px 24px;font-family:${font};color:${ink};">
<p style="margin:0 0 4px;font-size:13px;color:${muted};">George's Football Pool</p>
<h1 style="margin:0 0 16px;font-size:26px;line-height:1.25;color:${ink};">Your ${season} picks</h1>
<p style="margin:0;font-size:15px;line-height:1.5;">${e(intro)}</p>
${banner}
${rounds.map((r) => heading(ROUND_LABEL[r.round], "star") + list(r.picks.map((p, i) => row(p, i === 0)))).join("\n")}
${bowls.length ? heading("Bowl games", "bowl") + list(bowls.map((b, i) => row(b, i === 0))) : ""}
<p style="margin:28px 0 0;"><a href="${e(link)}" style="display:inline-block;background:${ballpoint};color:#FFFFFF;text-decoration:none;font-weight:700;font-size:15px;padding:12px 18px;border-radius:8px;">View your picks</a></p>
<p style="margin:12px 0 0;font-size:12px;color:${muted};">${e(link)}</p>
</td></tr></table>
</td></tr></table>
</body></html>`;

  const attachments = [...usedStickers].map((name) => ({
    filename: `sticker-${name}.png`,
    content: STICKER_PNG_BASE64[name],
    contentId: `sticker-${name}`
  }));
  return { subject, text, html, attachments };
}
