# Type and color direction

Decision (owner, 2026-12-03): "Let's do A, but bring the stickers in from C instead of the handwritten ones." Applied in the app; see `docs/design.md`.

For: the owner. Status: proposal, nothing in the app has changed yet.
See it: open `.superpowers/polish/design-direction.html` in a browser (it works on a phone too, and has a "bigger text" switch).

You said: "I don't love the current font and there seems to be a clash of simplicity with more doodly / whiteboardy stuff. I like both but I think they need to mesh together better."

## What clashes today, and why

**1. Three typefaces that never meet.**
- Titles, scores and nav labels use Sofia Sans Extra Condensed (`lib/fonts.ts:3`, `--font-display` in `app/globals.css:108`). It is a tall poster face. It looks great huge on the sign-in panel and cramped everywhere else.
- Everything else, including the game cards, uses whatever font the phone has (`--font-sans: system-ui`, `app/globals.css:133`). So an iPhone, a Windows laptop and an Android tablet all show a different site.
- Examples:
  - On the home page, "Leaderboard" is in the poster face and "View Your Picks" right under it is in the phone font, at a different size (`app/(dashboard)/page.tsx:37`).
  - The nav labels are the poster face at 12px, which is nearly unreadable (`components/navigation.tsx:120`).
  - The tiebreaker box is the biggest text on the picks page, in poster type (`components/picks/tiebreaker-field.tsx:60`).
  - Scores are poster type in the live strip and on player pages, but the phone font inside the game cards.

**2. The playful bits come from four different places, and none of them match the type.**

| Playful element | Where | Feels |
|---|---|---|
| Hand-drawn blue pen loop (`PenCircle`) around "4 points" | `components/auth/pen-circle.tsx:10`, used at `auth-screen.tsx:11`, `choose-player.tsx:156,178`, `season-history.tsx:34` | doodly |
| Dotted "menu" leader lines on the scoring list | `components/auth/auth-screen.tsx:38` | doodly |
| 👑 and 🚽 emoji for first and last place | `components/leaderboard.tsx:164,169`, `app/(dashboard)/leaderboard/[userId]/page.tsx:115,120` | cartoony, drawn by Apple or Google, not by us |
| Random rainbow-gradient avatar blobs | `components/leaderboard.tsx:150` (`avatar.vercel.sh`) | decorative noise |
| Pastel team-color washes on the game cards | `components/game-card/base-game-card.tsx:136-159` | soft, friendly (keep) |
| Black "marker" check circles, green check, red X on the cards | `base-game-card.tsx:28-51` | hand-marked sheet (keep) |
| Rainbow chart lines (blue, orange, green, yellow, pink) | `--chart-1..5`, `components/points-trend.tsx:24` | playful, unrelated to the rest |
| Score flash in goldenrod | `app/globals.css:300` | sporty |
| Sign-in goldenrod panel with the giant title | `components/auth/auth-screen.tsx:23` | bold poster |

| Simple and clean | Where |
|---|---|
| Flat white cards, slate page, navy "pen" buttons (shadcn defaults) | `app/globals.css:27-52`, `components/ui/*` |
| Thin line icons in the nav | `components/navigation.tsx:17` |
| Square bracket connector lines | `components/bracket/bracket-tree.tsx:30-34` |
| Badges for points ("22 points" in green, last place in red) | `components/leaderboard.tsx:175` |

So the pen loop is blue ballpoint, the emoji are glossy 3D, the avatars are neon gradients and the chart is a rainbow. Each one is fun alone, but together they look like four people decorated the site. And the plain parts don't speak the same language as any of them.

**3. Two greys, two greens, two reds.**
- The app frame is blue-grey slate (`#F1F5F9`, `#475569`). The game cards use neutral grey (`#4B5563`, `#1F2937`).
- "Right" is `#22C55E` on the cards and `#15803D` elsewhere. "Wrong" is `#EF4444` / `#E41B17` on the cards and `#B91C1C` elsewhere.
- The cards' values are the ones that stay. The fix is to choose neutrals from the cards' grey family and treat the card green and red as the bright versions of the text-safe green and red.

## What must not change

- **The original game cards** (`components/game-card/*`): the team-color washes, the round white logo badge, the green check and red X, and the goldenrod points chip.
- **The tokens the cards read**, kept in every direction: `--paper` `#FFFFFF`, `--goldenrod` `#F4C542`, `--miss` (the "out" label), the 12px `rounded-card` corner, the 1px `--line` edge, and `--ink` for the chip text. Each direction moves `--ink` and `--line` by a shade or less; the HTML preview shows this looks the same. If you want zero change, pin those two.
- **The only change to the cards is the font they inherit.** It is called out for each direction below.
- **Always**: "Bigger text and buttons" (`easy:`; text at least 18px, buttons at least 56px), WCAG AA contrast, free Google fonts through `next/font/google`, and phone, tablet and desktop.

## The three directions

The contrast numbers are WCAG ratios, on white and then on the page background. Text needs 4.5. Lines, icons and chart strokes need 3.

---

### A. Pick sheet and pen (recommended)

**The idea:** the site is Big George's printed pick sheet, and he marks it up in blue ballpoint. Everything printed is one clean sans. Everything playful is a pen mark, in one blue and one hand.

**Fonts**

| Role | Font | Notes |
|---|---|---|
| Titles | Instrument Sans Bold, 85% width | Slightly narrow, so it keeps some scoreboard punch without the poster squeeze |
| Section headings | Instrument Sans Semibold, 90% width | |
| Body, buttons, nav labels | Instrument Sans Regular / Semibold | Nav labels become 13px normal width: readable |
| Scores and points | Instrument Sans Bold with `tabular-nums` | Checked: the font has tabular figures (`tnum`), so columns of scores line up |
| Pen notes only | Kalam Bold, in ballpoint blue | A neat, legible handwriting; never used for anything you have to read to use the site |

**Where the pen is allowed**
- Yes:
  - the loop around the leader's points and around your pick in the bracket;
  - the 4-point championship on sign-in, and your season finish (today's `PenCircle` uses);
  - a pen-drawn crown for first place and a pen-drawn Toilet Bowl for last, replacing the emoji;
  - one handwritten note on an empty page.
- No: buttons, nav, forms, tables, scores, errors, or the game cards.
- At most one pen mark per row. In bigger-text mode, only the crown and the loops.

**Colors**

| Role | Hex | Contrast |
|---|---|---|
| Ink (text) | `#111827` | 17.7 / 16.1 |
| Muted text | `#4B5563` (same grey as the cards' mascot text) | 7.6 / 6.9 |
| Page | `#F3F4F6` (the cards' grey family, not slate) | |
| Paper (cards) | `#FFFFFF` | |
| Lines / strong lines | `#E5E7EB` / `#6B7280` | strong line 4.8 / 4.4 |
| Primary: ballpoint blue | `#1E3FAE` (white text on it: 8.8) | 8.8 / 8.0 |
| Accent: goldenrod (highlighter, points chip) | `#F4C542` | ink on it: 10.9 |
| Won (text) / card check fill | `#15803D` / `#22C55E` | 5.0 / 4.6 |
| Lost (text) / card X fill | `#B91C1C` / `#EF4444` | 6.5 / 5.9 |
| Chart lines | `#2F5BD3` `#D9622B` `#0E8A8A` `#A87700` `#B0428F`, other players `#D1D5DB` | 5.9, 3.7, 4.2, 4.0, 5.2 |
| Bigger-text overrides | muted `#374151`, won `#14532D`, lost `#991B1B`, strong line `#4B5563` | AAA |

The chart colors are a muted ink set (ballpoint blue, rust, teal, ochre, plum) instead of a rainbow. They have no pure green or red, so a trend line never looks like "won" or "lost".

**Next to the original cards**
- The page grey and the muted text come from the cards' own grey family, so the cards stop looking pasted in.
- The cards' black check circles and green and red marks already read as marks on a sheet. The pen layer joins them instead of competing.
- **Card font:** the cards inherit Instrument Sans. Its shapes and widths are close to the phone font they use today, so they look the same, just consistent on every device. Recommended.

**Bracket matchup cells:** white cells with a 1px grey edge and square 1.5px grey connector lines, like a printed bracket. Each row shows the seed (small, tabular), a small white logo badge, the name and the score. The winner is bold ink and the loser is muted. Your pick gets the pen loop. In bigger-text mode the small logo drops out so names have room.

**What changes in code**
- `lib/fonts.ts`:
  - `Instrument_Sans({ subsets: ['latin'], axes: ['wdth'], variable: '--font-instrument' })`
  - `Kalam({ weight: ['700'], subsets: ['latin'], variable: '--font-hand' })`
  - Remove Sofia.
- `app/layout.tsx:28`: put both font variables on `<html>`.
- `app/globals.css`:
  - `--font-sans` and `--font-display` become Instrument Sans, and add `--font-hand`.
  - Add a small `@utility` so `font-display` also gets `font-stretch: 85%` and slightly tight tracking.
  - New `:root` color values plus the `[data-easy]` overrides from the table.
- `lib/design-tokens.ts`: the same values. `tests/design-tokens.test.ts` checks every pair.
- `components/auth/pen-circle.tsx`: move to `components/doodles/` and add `PenCrown`, `PenToiletBowl` and `PenNote` (Kalam, blue). All use the same 2px round stroke and the same draw-once animation, which is already reduced-motion safe.
- `components/leaderboard.tsx:142-195` and `app/(dashboard)/leaderboard/[userId]/page.tsx:113-121`:
  - emoji become doodles;
  - the gradient avatars become initials in a pen-outlined circle;
  - the leader's points get the loop instead of the green badge, so green means only "won a game".
- `components/navigation.tsx:120,178`: labels in `font-sans` semibold. The active tab becomes a light blue tint with a blue underline.
- `components/auth/auth-screen.tsx:24`: `font-display` instead of `sofia.className`. The scoring list keeps its dotted leaders.
- `docs/design.md`: the Type section.
- The new bracket matchup cell: tokens only, plus `PenCircle` on your pick.

**Effort: M** (one day, mostly mechanical). The cards are not touched.

---

### B. Game night

**The idea:** a stadium scoreboard with a coach's chalk talk on top. One type family in two widths, a dark navy app bar with goldenrod "bulbs", and chalk X's and O's only on the dark parts.

**Fonts**

| Role | Font | Notes |
|---|---|---|
| Titles, section headings | Barlow Condensed Bold / Semibold | Condensed, but much less squeezed than today's face |
| Body, buttons, nav labels | Barlow Regular / Semibold, normal width | Nav labels at 13px |
| Scores | Barlow Condensed Bold, `tabular-nums` | Checked: has `tnum` |
| Playful layer | No handwriting font | Chalk strokes drawn as SVG with a broken, chalky dash |

**Where the chalk is allowed**
- Yes, but only on night-navy surfaces: the app bar, the sign-in panel, the champion band, and empty states.
- No: anything white, which means rows, cards, forms and charts. There, first and last place become plain 2px line icons (crown, toilet) in the same weight as the nav icons.

**Colors**

| Role | Hex | Contrast |
|---|---|---|
| Night (ink, app bar) | `#0F1B2D` | 17.3 / 15.0 |
| Muted | `#475467` | 7.7 / 6.7 |
| Page / paper | `#ECEFF3` / `#FFFFFF` | |
| Lines / strong lines | `#DCE1E8` / `#667085` | strong line 5.0 / 4.3 |
| Primary: navy | `#13294B` (white on it: 14.5) | 14.5 / 12.6 |
| Accent: goldenrod (sign-in button on the dark bar, first-place rank tile, active-tab edge) | `#F4C542` | on night: 10.6 |
| Chalk (on navy only) | `#E8EDF3` | on night: 14.7 |
| Won / lost | `#15803D` / `#B91C1C`, with the card fills `#22C55E` / `#EF4444` | 5.0 / 4.4 and 6.5 / 5.6 |
| Chart lines | `#2563C9` `#E0661F` `#0E8F86` `#A87700` `#9B3FB0`, other players `#CBD3DE` | all at least 3.4 |

**Next to the original cards**
- The team-color washes look good under a dark bar; it reads like a TV broadcast.
- Goldenrod becomes the "lights" color across the site, so the points chip finally has relatives.
- **Card font:** the cards inherit Barlow. It is a bit narrower and rounder than today, so long names like "Mississippi State" wrap less. This is a visible but friendly change. Call it out before shipping.

**Bracket matchup cells:** square-cornered white cells with 2px slate connectors. The winner's score is lit on a navy tile in goldenrod digits, like a scoreboard. Your pick gets a goldenrod notch on the left edge.

**What changes in code**
- `lib/fonts.ts`: `Barlow` (400, 500, 600, 700) and `Barlow_Condensed` (600, 700).
- `app/globals.css` and `lib/design-tokens.ts`: new tokens, plus new `--night` and `--chalk-line` tokens.
- `app/(dashboard)/layout.tsx:36`: the header becomes a navy band.
- `components/navigation.tsx`: rail and sheet colors.
- A new `components/doodles/chalk-*.tsx` kit.
- `auth-screen.tsx` and `champion-band.tsx`: the panels become navy with chalk.
- Leaderboard: the emoji become icons, and the first-place rank tile turns goldenrod.

**Effort: M to L.** The dark header touches more screens and needs a contrast pass on every control that sits in it, including the Clerk account button.

---

### C. Backyard rounded

**The idea:** soft, chunky and friendly. Rounded letters and pill buttons, and every playful bit becomes a die-cut sticker with the same white outline.

**Fonts**

| Role | Font | Notes |
|---|---|---|
| Titles, headings, nav labels | Fredoka Semibold / Medium | Fredoka has no tabular figures, so never use it for scores |
| Body | Nunito Regular / Semibold | |
| Scores | Nunito ExtraBold | Checked: its figures are tabular by default |
| Playful layer | SVG stickers | Crown, Toilet Bowl, a star for your pick, the champion |

**Where stickers are allowed**
- Yes: first and last place, your bracket pick, the champion, empty pages, and sign-in.
- No: buttons, forms, numbers and game cards. Never two stickers touching.

**Colors**

| Role | Hex | Contrast |
|---|---|---|
| Ink | `#1E1B2E` | 16.8 / 15.2 |
| Muted | `#55526B` | 7.5 / 6.8 |
| Page / paper | `#F4F3F8` / `#FFFFFF` | |
| Lines / strong lines | `#E4E2EE` / `#75728C` | strong line 4.6 / 4.2 |
| Primary: grape | `#5B3CC4` (white on it: 7.3); tint `#EEEAFB` | 7.3 / 6.6 |
| Accent: goldenrod | `#F4C542` | ink on it: 10.3 |
| Won / lost | `#15803D` / `#B91C1C` | 5.0 / 4.5 and 6.5 / 5.9 |
| Chart lines | `#5B3CC4` `#E8612C` `#0E8F8F` `#A87700` `#D0417F`, other players `#D6D3E4` | all at least 3.4 |

**Next to the original cards**
- This direction has the most friction with the cards.
- Its other corners are 16 to 20px. If the shared `rounded-card` token grows, the original cards change shape, so the token has to be split (a new `--radius-panel` for everything except the cards). Even then, the cards' 12px corners look sharp beside the soft ones.
- **Card font:** the cards inherit Nunito, the biggest change of the three. Rounded letter endings alter the feel of the team names. Optionally, pin the cards to the old font with a wrapper class at the call sites.

**Bracket matchup cells:** rounded cells with a soft bottom edge and 3px rounded connector elbows. The winner row is tinted grape. Your pick gets a small star sticker.

**What changes in code**
- Fonts: `Fredoka` and `Nunito`.
- Tokens, plus a radius split in `app/globals.css`.
- `components/ui/button.tsx`, `badge.tsx`, `card.tsx`, `input.tsx` and `select.tsx`: pill and round shapes.
- Nav icons at 2.5px stroke.
- A new `components/doodles/sticker-*.tsx` kit.
- Leaderboard and auth swaps, as in A.

**Effort: L.** It touches every shadcn primitive, and the radius split has to keep the cards out.

---

## Recommendation: A, "Pick sheet and pen"

1. **It is already what the site is.** The tokens are named `ink`, `pen`, `paper` and `chalk`, the one doodle you have is a pen loop, and the cards' check marks already read as marks on a sheet. A finishes that idea instead of starting a new one.
2. **It fixes both complaints with one rule.**
   - The font: one family replaces the poster face and the phone font.
   - The clash: the playful layer becomes one pen, in one blue, in one hand, and only on things worth marking. Simple is the sheet; playful is what Big George writes on it.
3. **It changes the beloved cards the least.** Instrument Sans is close to what they render today. Their neutral greys become the site's greys.
4. **It is the easiest on everyone's eyes, and it is the cheapest.** Readable 13px nav labels, a hand font that is never needed to use the site, and AA everywhere with AAA in bigger-text mode, all for an M effort.

If you want more Saturday-night energy, **B** is a strong second. It is the only one that makes goldenrod feel like part of a system, at the cost of a dark header. **C** is the most "family", but it fights the original cards' shape.
