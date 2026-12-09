# Phase 8 — Email receipts (design)

Date: 2026-12-07. Status: draft for owner approval.

## Why
Players like a receipt of their picks in their own inbox, as well as having them saved on the site. The email is a plain record of exactly what was submitted, not a live view.

## Goals
- One receipt email per player per season, sent right after "Submit my picks" succeeds on the site.
- Shows everything submitted: every bowl pick, the full CFP bracket, the champion, and the tiebreaker score.
- Comes from the pool's own domain (`georgesfootballpool.com`).

## Non-goals
- No reminders, standings emails, or results emails.
- No email for sheets that came in by CSV upload (those players may never have signed in).
- No edits-after-submit emails (a submitted sheet is final).

## Anti-goals (failure even if it "works")
- A failed or slow email blocks or delays a submit.
- A receipt shows picks that differ from what is saved in the database.
- An API key or another player's data reaches the browser.
- Real emails go out from local dev or Vercel previews.

## Approaches
1. **Resend from the owned domain (CHOSEN by owner, 2026-12-07).** Free tier: 3,000/month, 100/day. Needs DNS records (SPF/DKIM) on georgesfootballpool.com. Branded sender and better deliverability.
2. Gmail SMTP with an app password. No DNS work, but it sends from the owner's personal Gmail, has a ~500/day cap, and ties the site to the owner's Google account. Rejected.
(Brevo was dropped: it's the same kind of service as Resend with lower free limits.)

## Design
- **Trigger:** `POST /api/picks/me/submit`. After `submitPickSheet` succeeds, schedule the send with Next's `after()` so the response is not delayed. Any error is caught and logged, never thrown to the player.
- **Recipient:** the player's stored verified email (`users.email`). If it is null, skip and log.
- **Content:** built from the saved sheet read back from the DB (not from the request).
  - Subject: `Your 2026 picks — George's Football Pool`.
  - Body: player name; submitted time (US Eastern); bowls in kickoff order (`Bowl name — your pick (vs opponent)`); the CFP bracket by round; the champion; the tiebreaker total; a link to `/picks?year=2026`; the line "Your picks are final. Keep this email as your receipt."
  - Both HTML (simple inline-styled, pool colors: ink/paper, ballpoint #1E3FAE) and plain text.
- **Module:** `lib/server/email/` holds `sendEmail()` behind `EMAIL_PROVIDER`:
  - `resend`: sends through Resend's HTTP API with the `resend` npm package.
  - `log` (the default): prints the email to the server log and sends nothing.
  - Server-only (`import "server-only"`).
- **Env vars:** `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM` (e.g. `George's Football Pool <picks@georgesfootballpool.com>`), and optional `EMAIL_REPLY_TO` (owner's address, so replies reach a person). Production gets `resend`. Preview and Development stay on `log`.
- **Record:** a new nullable column `pick_submissions.receipt_sent_at` (migration 0013), set when Resend accepts the send. It records who got a receipt and guards against duplicates.
- **Admin re-send:** a small "Email receipt" action per submitted player on the admin page. It sends the same email again, for when someone says they never got it.
- **Setup steps (owner + Claude):** create a Resend account, add the domain in Resend, add its DNS records (through Vercel if Vercel hosts the DNS), wait for verification, then put the env vars in Vercel Production.

### Email sketch
```
Subject: Your 2026 picks — George's Football Pool

Hi Curtis, here are the picks you submitted on Dec 9, 2026 at 8:14 PM ET.
Your picks are final. Keep this email as your receipt.

BOWLS
  Dec 13  Cure Bowl ............ Ohio (vs Jacksonville St)
  Dec 16  Boca Raton Bowl ...... James Madison (vs Western Ky)
  ...
COLLEGE FOOTBALL PLAYOFF
  First round:  Oregon, Penn St, Texas, Notre Dame
  Quarterfinals: ...
  Semifinals:   Ohio St, Oregon
  Champion:     Ohio St
TIEBREAKER  Championship total points: 52

View your picks: https://georgesfootballpool.com/picks?year=2026
```

## Left to the builder
- Exact HTML layout within the pool's look (frontend-design skill applies).
- Admin re-send placement and wording.
- Tests: only for building the receipt from saved data and the `receipt_sent_at` update (light-tests rule).

## Constraints
- Ship before 2026 picks open (first bowl mid-December).
- Resend free tier allows 100 emails/day, which covers the pool.
- Node 26 for tests.
