# Admin page redesign + read-only viewer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (chosen: native, inline) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Make the admin Players list easy to read (status icons, summary, copy-paste exports, 3-dots actions) and add a read-only admin view for emails in `VIEWER_EMAILS`.

**Architecture:** One admin page that renders by role. Server computes `isViewer` per request from `VIEWER_EMAILS` (never stored). Read admin endpoints use a new guard `withAdminView`; every write endpoint stays `withAdmin`. Export lists come from a pure function.

**Tech Stack:** Next.js app router, Clerk, drizzle/Postgres, TanStack Query, shadcn/ui (`dropdown-menu`), `node:test` (`npm test`), `npm run typecheck`.

**Spec:** docs/superpowers/specs/2026-12-16-admin-page-redesign-design.md

## Global Constraints
- Env var is `VIEWER_EMAILS`, comma-separated, case-insensitive, matched only against a **verified** primary email (same rule as `isVerifiedAdmin`).
- Viewer role is never written to the database; admin wins when an address is in both lists.
- Write routes keep `withAdmin`; the route table test must show it.
- Icons: green check, red X, yellow dash; each paired with a text label (not colour alone).
- Export: one address (or name) per line; not-signed-up export is names only; not-signed-up players limited to `lastSeason >= season - 2` (3 seasons).
- Plain wording: "Email a copy of their picks", "Merge with another player", "Remove their sign-up".

## Review Focus
- Unverified email on `VIEWER_EMAILS` never grants viewing (test in Task 1).
- A viewer calling any write route gets 403 (route table test, Task 1).
- Player with no email in "signed up" lists is skipped from email export but counted (Task 2).
- Draft-only player lands in "signed up, not submitted" (Task 2).
- Duplicate/blank/mixed-case emails collapse to one lowercase line (Task 2).

---

### Task 1: Viewer role and guards
**Files:**
- Modify: `lib/access.ts`, `lib/server/guards.ts`, `lib/server/viewer.ts`, `components/auth/viewer-context.tsx`, `app/(dashboard)/layout.tsx:24`, `components/navigation.tsx:101`, `app/(dashboard)/admin/layout.tsx`, `app/api/admin/users/route.ts`, `app/api/admin/sync-status/route.ts`, `tests/route-access.test.ts`
- Test: `tests/viewer-access.test.ts`

**Interfaces:**
- Produces: `PoolUser.isViewer?: boolean`; `isViewerEmail(email: string | null, viewerEmails: string | undefined): boolean`; `decideAccess(viewer, needs: "player" | "admin" | "admin_view")`; `withAdminView` and `requireAdminView` from `lib/server/viewer.ts`; `ClientViewer = { playerId: string; isAdmin: boolean; isViewer: boolean } | null`.

- [ ] Write failing tests in `tests/viewer-access.test.ts`: `isViewerEmail` matches case-insensitively and ignores blanks; `decideAccess(player(isViewer), "admin_view").ok === true`; same viewer with `"admin"` → `not_admin` 403; plain player with `"admin_view"` → 403; admin passes both; signed_out → 401.
- [ ] Run `npm test` — expect the new tests to fail (missing exports).
- [ ] Implement in `lib/access.ts` (`isViewerEmail` mirrors `isAdminEmail`; `decideAccess` allows `admin_view` for `isAdmin || isViewer`; error text "Only the pool admin or a viewer can see this"). In `viewer.ts` `getViewer`: after the admin promotion step, set `isViewer = isVerifiedEmailIn(user, process.env.VIEWER_EMAILS)` on the returned user (no DB write). Add `requireAdminView`/`withAdminView` to `createGuards`.
- [ ] Update `tests/route-access.test.ts`: add `withAdminView` to the `Guard` type and both regexes; set `admin/sync-status` and `admin/users` GET to `withAdminView`.
- [ ] Switch those two routes to `withAdminView`; `admin/layout.tsx` uses `decideAccess(viewer, "admin_view")`; pass `isViewer` through `ClientViewer` in `(dashboard)/layout.tsx`; nav shows the admin link when `isAdmin || isViewer`.
- [ ] Run `npm test` and `npm run typecheck` — all pass. Commit `feat: viewer role for the admin page`.

### Task 2: Export lists
**Files:** Create `lib/admin-export.ts`; Test `tests/admin-export.test.ts`

**Interfaces:**
- Consumes: `AdminPlayer` from `db/utils/pool-users`.
- Produces: `exportLists(players: AdminPlayer[], season: number): { submitted: string[]; notSubmitted: string[]; notSignedUp: string[]; noEmail: number }` — `submitted`/`notSubmitted` are unique lowercase emails of linked players (sheetStatus `submitted` vs `draft`/`none`), sorted; `notSignedUp` are trimmed names of unlinked players with `lastSeason !== null && lastSeason >= season - 2`, sorted case-insensitively; `noEmail` counts linked players without an email.

- [ ] Write failing tests covering the five Review Focus bullets above plus the 3-season cutoff boundary (lastSeason = season-2 included, season-3 excluded, null excluded).
- [ ] Run `npm test` — fail. Implement `exportLists`. Run — pass. Commit `feat: admin export lists`.

### Task 3: Players list UI
**Files:** Modify `components/admin/players-section.tsx`; Create `components/admin/status-icon.tsx`

**Interfaces:**
- Consumes: `exportLists`, `useViewer().isAdmin`, `DropdownMenu*` from `components/ui/dropdown-menu`.
- Produces: `StatusIcon({ state: "yes" | "no" | "partial"; label: string })`; `PlayersSection({ readOnly }: { readOnly: boolean })`.

- [ ] Summary line: "N signed up · N submitted · N draft only · N not signed up".
- [ ] Row: name; email; three labelled icons (Signed up, Submitted, Draft picks — yellow dash only when `sheetStatus === "draft"`).
- [ ] Export group (visible to everyone): three Copy buttons with counts, `navigator.clipboard.writeText(lines.join("\n"))`, toast "Copied N emails"/"Copied N names"; note under the not-signed-up button: "No email on file for these players, so this is names only."
- [ ] Row actions in a 3-dots `DropdownMenu` (aria-label "Actions for {name}"): Email a copy of their picks (only when submitted + email), Merge with another player, Remove their sign-up (only when linked). Hidden entirely when `readOnly`. Keep existing dialogs and backfill button (backfill hidden when `readOnly`).
- [ ] `npm run typecheck` passes. Commit `feat: clearer players list`.

### Task 4: Viewer mode on the page, docs, verify
**Files:** Modify `app/(dashboard)/admin/page.tsx`, `.env.example`, `README.md`

- [ ] Admin page: `readOnly = !viewer.isAdmin`; show a "View only" badge; wrap Teams/Games/Picks in a collapsed "Data tools" `<details>` rendered only when not read-only; pass `readOnly` to `PlayersSection`; the auto-update status line stays visible.
- [ ] Document `VIEWER_EMAILS` in `.env.example` and README (next to `ADMIN_EMAILS`).
- [ ] Run `npm test`, `npm run typecheck`, `npm run lint` if present; run the app locally with `VIEWER_EMAILS` and `ADMIN_EMAILS` set and check admin vs viewer rendering in the browser pane. Commit `feat: read-only admin view`.
