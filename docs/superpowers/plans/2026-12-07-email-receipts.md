# Email Receipts (Phase 8) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Email each player a receipt of their full pick sheet right after a successful site submit, with an admin re-send.

**Architecture:** A pure builder (`lib/email/receipt.ts`) turns a plain `ReceiptInput` into subject/text/html. A server-only sender (`lib/server/email/send.ts`) picks `log` or `resend` from `EMAIL_PROVIDER`. A DB module (`db/utils/pick-receipt.ts`) loads the saved sheet, sends, and stamps `pick_submissions.receipt_sent_at`. The submit route schedules it with Next's `after()`. The admin route calls the same function with `force: true`.

**Tech Stack:** Next 16 (App Router, `after` from `next/server`), Drizzle + Postgres, `resend` npm package, node:test via tsx.

**Spec:** `docs/superpowers/specs/2026-12-07-email-receipts-design.md`

## Global Constraints
- Node 26 for tests: `source ~/.nvm/nvm.sh && nvm use`, then `npm test` and `npx tsc --noEmit`.
- Light tests: test only data logic (the receipt builder, provider choice). No UI/copy tests.
- A failed or slow email never blocks or delays a submit; errors are caught and logged.
- No secret reaches the client. Email code under `lib/server/` imports `"server-only"`.
- `EMAIL_PROVIDER` defaults to `log` (prints, sends nothing). Only Production sets `resend`.
- Env vars: `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM` (default `George's Football Pool <picks@georgesfootballpool.com>`), `EMAIL_REPLY_TO` (optional).
- Subject, verbatim: `Your ${season} picks — George's Football Pool`.
- Body line, verbatim: `Your picks are final. Keep this email as your receipt.`
- Times shown in US Eastern (`America/New_York`).
- Site link: `https://georgesfootballpool.com/picks?year=${season}`.
- HTML: simple inline styles, ink/paper, ballpoint `#1E3FAE`, Instrument Sans with system sans fallback. The frontend-design skill applies to the HTML layout.

## Review Focus
1. A player name or team name with `<`, `&` or quotes → the HTML is escaped, not injected (test in Task 1).
2. A submit at 11:30 PM ET (next day UTC) → the receipt shows the Eastern date, not the UTC date (test in Task 1).
3. A bowl with a null `name` → the line falls back to `Bowl game` and never prints "null" (test in Task 1).
4. `EMAIL_PROVIDER=resend` with no `RESEND_API_KEY` → falls back to `log` with a warning, never throws at submit (test in Task 2).
5. A player with no stored email, or a submit by CSV → no send, no error, and `receipt_sent_at` stays null (handled in Task 3; checked by the reviewer).

---

### Task 1: Receipt builder (pure)

**Files:**
- Create: `lib/email/receipt.ts`
- Test: `tests/email-receipt.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type ReceiptBowl = { kickoff: Date; name: string | null; pick: string; opponent: string };
  export type ReceiptRound = { round: CfpRound; picks: string[] }; // CfpRound from lib/cfp.ts, slot order
  export type ReceiptInput = {
    playerName: string; season: number; submittedAt: Date;
    bowls: ReceiptBowl[]; rounds: ReceiptRound[]; champion: string | null; tiebreaker: number;
  };
  export type ReceiptEmail = { subject: string; text: string; html: string };
  export function buildPickReceipt(input: ReceiptInput): ReceiptEmail;
  ```

- [ ] **Step 1: Write the failing tests** in `tests/email-receipt.test.ts`:
  - `subject` === `"Your 2026 picks — George's Football Pool"`.
  - `text` contains `"Your picks are final. Keep this email as your receipt."`, `"Championship total points: 52"`, `"Champion: Ohio St"` and `"https://georgesfootballpool.com/picks?year=2026"`.
  - Bowls passed out of order come out in kickoff order: the index of `"Cure Bowl"` is less than that of `"Boca Raton Bowl"` in `text`.
  - A bowl line reads `Ohio (vs Jacksonville St)`.
  - `submittedAt = new Date("2026-12-10T04:30:00Z")` → `text` contains `"Dec 9, 2026"` and `"11:30 PM ET"`.
  - A bowl with `name: null` → `text` contains `"Bowl game"` and not `"null"`.
  - `playerName: "A <b>&</b>"` → `html` contains `"A &lt;b&gt;&amp;&lt;/b&gt;"` and not `"<b>&</b>"`.
  - Round labels in `text`: `First round`, `Quarterfinals`, `Semifinals` (championship is shown as `Champion:`).

- [ ] **Step 2: Run** `npm test` → the new tests FAIL (module not found).

- [ ] **Step 3: Implement `buildPickReceipt`.** Format dates with `Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", ... })`. Add a local `escapeHtml` for every interpolated value in `html`. The layout follows the spec's sketch (greeting, final line, BOWLS, COLLEGE FOOTBALL PLAYOFF, TIEBREAKER, link). Bowl lines show the short date (`Dec 13`). If `rounds` is empty and `champion` is null (a season with no bracket), leave the playoff section out.

- [ ] **Step 4: Run** `npm test` and `npx tsc --noEmit` → PASS.

- [ ] **Step 5: Commit** `feat: build pick receipt emails`.

---

### Task 2: Sender behind EMAIL_PROVIDER

**Files:**
- Create: `lib/server/email/config.ts`, `lib/server/email/send.ts`
- Modify: `package.json` (add `resend`, latest), `.env.example`
- Test: `tests/email-config.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // config.ts (pure, no "server-only" so it can be tested)
  export type EmailConfig =
    | { provider: "log"; from: string; replyTo: string | null; warning: string | null }
    | { provider: "resend"; apiKey: string; from: string; replyTo: string | null; warning: null };
  export function emailConfig(env: Record<string, string | undefined>): EmailConfig;
  // send.ts ("server-only")
  export type OutgoingEmail = { to: string; subject: string; text: string; html: string };
  export type SendResult = { ok: true; provider: "log" | "resend" } | { ok: false; error: string };
  export async function sendEmail(email: OutgoingEmail): Promise<SendResult>;
  ```

- [ ] **Step 1: Write the failing tests:**
  - `emailConfig({})` → `provider: "log"`, `from` === `"George's Football Pool <picks@georgesfootballpool.com>"`, `replyTo: null`.
  - `emailConfig({ EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_x", EMAIL_REPLY_TO: "a@b.c" })` → `provider: "resend"`, `apiKey: "re_x"`, `replyTo: "a@b.c"`.
  - `emailConfig({ EMAIL_PROVIDER: "resend" })` → `provider: "log"` with a non-null `warning`.
  - `emailConfig({ EMAIL_PROVIDER: "carrier-pigeon" })` → `provider: "log"` with a non-null `warning`.

- [ ] **Step 2: Run** `npm test` → FAIL.

- [ ] **Step 3: Implement.** `npm install resend@latest`. `sendEmail` reads `emailConfig(process.env)` and logs any `warning` once. For `log`, it `console.info`s the to/subject/text and returns `{ ok: true, provider: "log" }`. For `resend`, it calls `new Resend(apiKey).emails.send({ from, to, subject, text, html, replyTo })` and maps the SDK's `{ error }` to `{ ok: false }`. It never throws: wrap the call in try/catch.

- [ ] **Step 4: Run** `npm test` and `npx tsc --noEmit` → PASS.

- [ ] **Step 5: Commit** `feat: email sender behind EMAIL_PROVIDER`.

---

### Task 3: Send on submit and record it

**Files:**
- Modify: `db/schema/pickSubmissions.ts` (add `receiptSentAt: timestamp('receipt_sent_at')`, nullable)
- Create: `db/migrations/0013_*.sql` via `npm run db:generate` (plain `ADD COLUMN`, no backfill)
- Create: `db/utils/pick-receipt.ts`
- Modify: `app/api/picks/me/submit/route.ts`

**Interfaces:**
- Consumes: `buildPickReceipt`/`ReceiptInput` (Task 1), `sendEmail` (Task 2), `loadSeasonBracket` (`db/utils/season-bracket.ts`), `getRound` (`lib/cfp.ts`).
- Produces:
  ```ts
  export type ReceiptOutcome = "sent" | "logged" | "no_email" | "not_submitted" | "already_sent" | "failed";
  export async function sendPickReceipt(userId: string, season: number, opts?: { force?: boolean }): Promise<ReceiptOutcome>;
  ```

- [ ] **Step 1: Schema + migration.** Add the column, run `npm run db:generate`, rename the file to `0013_pick-receipts.sql` (and its journal tag) to match the repo's naming, then `npm run db:migrate` against the local DB.

- [ ] **Step 2: Implement `sendPickReceipt` in `db/utils/pick-receipt.ts`.** Order of checks:
  1. Load the `pick_submissions` row for (user, season). If there is none → `not_submitted`.
  2. If `source = 'csv'` and not `force` → `not_submitted` (CSV sheets get no automatic receipt). Admin `force` may still send.
  3. If `receipt_sent_at` is set and not `force` → `already_sent`.
  4. If `users.email` is null → `no_email`.
  5. Build the input from the DB, not from the request:
     - Bowls: the user's picks joined to `games` where `cfp_slot is null`, with team names for the winning and losing teams (`teams.name`); `kickoff` = `games.game_date`.
     - Rounds: picks on games with a `cfp_slot`, grouped by `getRound(slot)` in slot order. Champion = the pick on slot 11.
     - Tiebreaker: `score_predictions.score`; `submittedAt` from the submission row.
  6. `sendEmail(...)`. On `ok` with provider `resend`, set `receipt_sent_at = now()` → `sent`. On `ok` with `log` → `logged` (do not stamp). Otherwise log the error → `failed`.
  - Wrap everything in try/catch: any throw → `console.error` and `failed`.

- [ ] **Step 3: Wire the submit route.** In `app/api/picks/me/submit/route.ts`, right after `submitPickSheet` resolves, call `after(() => sendPickReceipt(user.id, parsed.season))` (`after` from `next/server`) before returning the JSON. The response is unchanged.

- [ ] **Step 4: Verify locally.** Run `npx tsc --noEmit` and `npm test`. Then, with the dev server and `EMAIL_PROVIDER` unset, submit a full sheet on the local open season (`npm run db:seed-mock -- --open` if needed). The server log shows the receipt text with the right picks, and the submit response time is unaffected.

- [ ] **Step 5: Commit** `feat: email a pick receipt after submit`.

---

### Task 4: Admin re-send

**Files:**
- Create: `app/api/admin/users/[userId]/receipt/route.ts`
- Modify: `components/admin/players-section.tsx` (add the button), and the admin API client and hooks used by players-section (where `unlink` is called)

**Interfaces:**
- Consumes: `sendPickReceipt(userId, season, { force: true })` (Task 3); `currentSeason()` from `lib/server/current-season`; the `withAdmin` and `isUuid` pattern from `app/api/admin/users/[userId]/unlink/route.ts`.
- Produces: `POST /api/admin/users/:userId/receipt` → 200 `{ outcome }` for `sent` or `logged`; 404 `{ error: "That player hasn't submitted picks this season." }` for `not_submitted`; 422 `{ error: "That player has no email address on file." }` for `no_email`; 502 `{ error: "Couldn't send the email. Try again." }` for `failed`.

- [ ] **Step 1: Route.** Use the same shape as unlink: validate the uuid, call with `force: true` for `currentSeason()`, and map the outcomes as above.
- [ ] **Step 2: Button.** In the players list, for rows with `sheetStatus === "submitted"` and a non-null `email`, add an outline `Email receipt` button (`h-11`, like the neighboring buttons). It's disabled while pending, and shows "Receipt sent" or the error text inline afterwards. Use the frontend-design skill and match the existing admin buttons; no new styles.
- [ ] **Step 3: Verify.** `npx tsc --noEmit`. Locally, click the button for a submitted mock player that has an email → the server log shows the receipt.
- [ ] **Step 4: Commit** `feat: admin can re-send a pick receipt`.

---

### Task 5: Docs and production setup (controller, not implementer)

- [ ] README: a short "Email receipts" section listing the env vars and saying that `log` is the default.
- [ ] Resend (owner's account, through the Resend MCP): add the domain `georgesfootballpool.com` in region us-east-1, read its DNS records, and add them in Vercel DNS (`mcp__vercel__create_record`, team `declan-bradys-projects`). Verify the domain, then create a sending-only API key scoped to that domain.
- [ ] Vercel Production env: `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` (owner's choice). Preview and Development get no `EMAIL_PROVIDER`.
- [ ] Production migration 0013 runs with the deploy (same as 0012).
- [ ] After merge: one real submit (or admin re-send) to the owner's own address, and check that it lands in the inbox, not spam.
- [ ] Commit `docs: email receipts setup`; PR, Vercel checks green, merge.
