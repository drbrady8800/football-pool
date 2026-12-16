# Admin page: easier to read, safer actions, read-only viewer

Status: draft for owner approval (2026-12-16). Nothing built yet.

## Why
The admin (and later a non-technical helper, "Uncle Paul") needs to see at a glance who has signed up, who has submitted picks and who has only a draft, and to email groups of people without hunting through rows. Today every row shows its actions (Email receipt, Merge, Unlink) as always-visible buttons that are easy to hit by accident, and the status is a line of grey text.

## Goals
1. Players list shows three icons per player: signed up, submitted, draft.
   - Signed up: green check / red X.
   - Submitted: green check / red X.
   - Draft picks: yellow dash when the player has saved picks but not submitted; otherwise nothing extra (the submitted check covers the rest).
2. A short summary on top: "X signed up, Y submitted, Z draft only, W not signed up".
3. Export buttons that copy a plain list to the clipboard, ready to paste into an email:
   - Signed up and submitted (emails)
   - Signed up, not submitted (emails; includes draft-only)
   - Not signed up (names only: these players have no email on file)
4. Row actions (Email receipt, Merge into, Unlink) move into a 3-dots menu. Unlink and Merge keep their existing confirmation dialogs.
5. Read-only version of the same page for emails listed in a new env var `VIEWER_EMAILS`. Same layout, but every write control is hidden and every write API refuses.
6. Plain language throughout. Technical tools (Teams, Games, Picks import) go under a collapsed "Data tools" section, hidden for viewers.

## Non-goals
- No change to how players sign up, claim a player, or how emails are stored.
- No import of emails for players who have not signed up (owner confirmed names only is fine).
- No per-viewer permissions beyond "view everything the admin page shows".

## Decisions (owner's words vs. my calls)
Owner: names only for not-signed-up; icons green check / red X / yellow dash; 3-dots menu; copy-paste export; read-only version driven by an env var of emails; owner keeps full access.

My calls (flag if wrong):
- Viewer sees player emails and pick status, same as the admin. Rationale: Uncle Paul is trusted and the page is meant to mirror the admin's.
- Export covers every player who signed up, plus not-signed-up players who played in the last 3 seasons (by `lastSeason`), so long-gone players do not flood the email blast. The count is shown on the button and the window is one constant.
- Copy format (changed by owner after review): all three lists copy player **names, comma separated**, not emails. A "Copy" button per group with a toast "Copied 12 names". No CSV download.
- Viewer detection works like admin but is never written to the database: `VIEWER_EMAILS` (comma-separated, case-insensitive) matched against the verified primary email on each request. Removing an address removes access immediately. (Admin promotion is persisted today; I'm deliberately not copying that.)
- An address in both lists is an admin.

## Approaches considered
A. One admin page, role-aware (recommended). `getViewer` gains a `role: "admin" | "viewer" | "player"`. The page renders the same list; write controls render only for admins. Write endpoints keep `withAdmin`, which a viewer fails. Read endpoints switch to a new `withAdminOrViewer`. Least code, one page to keep correct, and the server (not the UI) enforces read-only.
B. A separate `/admin-view` page. Clear separation, but two pages drift apart and the list code is duplicated.
C. Share a link with a secret token instead of an email list. Simple for Uncle Paul but a leaked link is full access to emails, and the owner asked for an email-based variable.

Chosen: A.

## Design
- `lib/access.ts`: add `isViewerEmail` (mirrors `isAdminEmail`) and extend `decideAccess` to accept `needs: "viewer"` (admin or viewer passes). Unit tests: admin passes both, viewer passes viewer only, player fails both, unverified email never counts.
- `lib/server/viewer.ts`: compute `isViewer` from `VIEWER_EMAILS` per request; expose it on the viewer user. No DB write.
- Server guards: `withAdminOrViewer` for `GET /api/admin/users` and `GET /api/admin/sync-status`. All POST/PATCH/DELETE admin routes stay on `withAdmin`. Test: a viewer gets 403 on every write route.
- `app/(dashboard)/admin/layout.tsx`: allow admin or viewer; the "Only the pool admin" screen stays for everyone else.
- Admin page client: read `isAdmin` from the existing viewer context. Viewers see a "View only" badge and no buttons, menus, file input or Data tools.
- `components/admin/players-section.tsx`: summary line, three icon columns with text labels (not colour alone, for accessibility), export group, 3-dots menu (existing dropdown component), plain wording ("Email a copy of their picks", "Merge with another player", "Remove their sign-up").
- Export: pure function `exportLists(players, season, now)` returns the three lists; tested for the groups, the 3-season window, duplicates and missing emails.
- Env var documented in `.env.example` and README; set `VIEWER_EMAILS` in Vercel production once the owner gives the address.

## Left to the builder
Exact icons and spacing, mobile layout of the row, wording of toasts.

## Risks
- A viewer sees player emails: acceptable per the owner, and only for addresses the owner lists.
- Reusing `decideAccess` means any future admin route must choose `withAdmin` vs `withAdminOrViewer` deliberately; default stays admin-only.
