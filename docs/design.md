# Design

One set of tokens, defined once in `app/globals.css` and mirrored in `lib/design-tokens.ts` (Clerk and the contrast tests read that copy). `tests/design-tokens.test.ts` fails if the two differ, if any text pair misses AA (AAA in easy mode), or if a component uses a raw color, a palette class, an arbitrary size or a stock shadow.

Direction (owner decision: Direction A, with Direction C's stickers): a pick sheet and pen. One family, Instrument Sans; flat white cards on a cool grey page; one ballpoint blue; a single set of die-cut stickers as the only playful layer. The game cards are the original (pre-v2) cards, restored verbatim by owner decision (2026-12-03); they are outside this design system.

## Colors

| Token | Normal | Easy | Class | Use for | Never for |
|---|---|---|---|---|---|
| `--ink` | `#111827` | same | `text-ink`, `foreground` | body text, active nav, selected segment | large fills except the active state |
| `--ink-muted` | `#4B5563` | `#374151` | `text-muted-foreground` | secondary text (dates, captions) | anything the person must act on |
| `--paper` | `#FFFFFF` | same | `bg-background`, `bg-card`, `bg-popover` | cards, menus, inputs | page background |
| `--chalk` | `#F3F4F6` | same | `bg-chalk`, `bg-muted` | page background, quiet hover | text |
| `--pen` | `#1E3FAE` | same | `bg-primary`, `text-pen`, `ring` | primary buttons, links, focus ring | status (won/lost) |
| `--pen-ink` | `#FFFFFF` | same | `text-primary-foreground` | text on pen and miss fills | |
| `--goldenrod` | `#F4C542` | same | `bg-goldenrod` | stake chip, active-nav edge | text, borders |
| `--turf` | `#15803D` | `#14532D` | `text-turf`, `bg-turf`, `success` | won, saved | buttons |
| `--miss` | `#B91C1C` | `#991B1B` | `text-miss`, `bg-miss`, `destructive` | lost, errors, destructive buttons | |
| `--drained` / `--drained-ink` | `#E5E7EB` / `#374151` | same | `bg-drained`, `text-drained-foreground` | a pick that can no longer score; skeletons | |
| `--line` | `#E5E7EB` | same | `border-border` (default) | card edges, dividers | input borders |
| `--line-strong` | `#6B7280` | `#4B5563` | `border-input` | input, select, outline-button borders (3:1) | text |
| `--scrim` | `rgb(17 24 39 / 0.6)` | same | `bg-scrim` | dialog and sheet overlay | |
| `--chart-1..5`, `--chart-muted` | chart values `#2F5BD3 #D9622B #0E8A8A #A87700 #B0428F`, others `#D1D5DB` | same | chart strokes | trend lines | text |

Team colors come from data (`teams.primary_color`) through inline `style`, never a literal.

### Game card

The game cards (`components/game-card/*`) are the original (pre-v2) cards, restored verbatim by owner decision on 2026-12-03. They keep their own raw colors and are listed in the token test's `KNOWN_OFFENDERS`. Do not restyle them to the tokens.


## Type

Instrument Sans everywhere (`next/font/google`, `lib/fonts.ts`; no handwriting font). Titles (`h1`) Bold at 85% width; section headings (`h2`/`h3`, `font-display`) Semibold at 90%; body Regular; nav labels Semibold 13px (`text-nav`, floored at 18px in easy mode); scores Bold with `tabular-nums`. Left-aligned; paragraphs `max-w-prose`. Won (`turf`) and lost (`miss`) are the only success and danger colors. The nav's active item is a light pen tint with a 4px pen underline. Avatars are white with a 1.5px pen ring and a pen initial (`avatar-ring`).

| Class | Size | Use |
|---|---|---|
| `text-xs` | 12px | badges only, never a sentence |
| `text-sm` | 14px | captions, table cells |
| `text-base` | 16px | body |
| `text-lg` | 18px | the one sentence on an empty state, lead text |
| `text-xl` / `text-2xl` | 21 / 24px | card titles |
| `text-3xl` / `text-4xl` | 36 / 48px | page titles, big scores |

## Stickers (the playful layer)

One `Sticker` component (`components/ui/sticker.tsx`), one style (`.sticker` in `app/globals.css`: white outline by `paint-order` stroke, 8 degree tilt, small drop shadow). Variants: `crown` (goldenrod) first place; `bowl` (light pen tint) last place; `star` (pen) your pick in the bracket and the sign-in panel; `trophy` (goldenrod) the champion band. Give meaningful ones a `label`; leave decorative ones without. Sizes follow rem, so they grow with easy mode. Allowed only on first or last place, a bracket pick, the champion, empty states and sign-in. Never on buttons, forms, numbers, tables or game cards, and never two touching.

## Space, size, shape

- Tailwind's 4px spacing scale only; no arbitrary values.
- `tap-target`: minimum height and width of `--tap` (44px, 56px in easy). Put `gap-tap` between neighboring tap targets.
- Radius by role: `rounded-control` (buttons, inputs, selects), `rounded-card` (cards, dialogs, sheets, menus), `rounded-pill` (chips, avatars, player pills).
- Shadow: cards are flat with a 1px `line` edge. Only floating layers (menus, popovers, dialogs, toasts) use `shadow-overlay`.
- Focus: 3px `pen` outline, 2px offset, on every focusable element (global rule).
- Motion only in answer to a tap; none under `prefers-reduced-motion` (global rule).

## Components

- `Button`: variants `default` (primary action), `outline` (second action), `ghost` (quiet, in toolbars), `destructive` (removes data), `link` (inline). Sizes `default`, `compact`, `icon` (square; still needs a text label nearby or `aria-label`).
- Dialog and sheet titles always go inside `DialogHeader` / `SheetHeader`: they reserve room for the "Close" text, which is absolutely positioned and would otherwise sit on top of the title.
- `Card` (flat, `CardTitle` in the display face), `Badge` (`default`, `outline`, `success`, `destructive`), `Input`, `Select`, `Dialog`, `Sheet`, `DropdownMenu`, `Tooltip`, `Tabs`, `Table`, `Skeleton`, toasts.

## States

| State | Use |
|---|---|
| Loading | `Skeleton` in the content's shape. Never a spinner alone; never on a background refetch. |
| Empty | `EmptyState`: one sentence and, if there is one, the link that fixes it. |
| Error | `ErrorState` with the `errorMessage()` text and a "Try again" button when a retry exists. |
| Signed out | `SignInPrompt`: "Sign in to {action}." and a Sign in button that returns to this page. |
| Locked, hidden until lock | Phase 5's `<LockCountdown>` and `<PicksHidden>`. |
| After a change | A toast whose title starts with `Saved`, or Phase 6's status bar on the picks page. |
| The pick deadline | Phase 5's `<LockCountdown>`: words only, no date or time. |

## Easy mode ("Bigger text and buttons")

The `data-easy` attribute on `<html>` (set in Part B) changes tokens, not pages: root font size 125% (body 20px), `text-xs` and `text-sm` floored at 18px, `--tap` 56px, `--tap-gap` 16px, darker muted, turf and miss text (AAA). The `easy:` variant styles one thing differently only when it is on (`easy:grid-cols-1`, `easy:hidden`). Easy shows one column everywhere and folds secondary detail (charts, extra stats) behind a "More" button (`MoreDetails`). Never hide a primary action in easy mode.

## Always on, for everyone

- WCAG AA contrast.
- Plain words on every button and label ("Save my picks"), never an icon alone.
- No hover-only or gesture-only actions.
- "Saved" after every change.
- Plain-language errors that say what to do next.
- The pick deadline as a countdown (no date and time needed).
- Works at 200% browser zoom.

## Copy

Sentence case, plain verbs, no middle dots, no arrow after link text. Errors say what to do next and never apologize. An action keeps one name through the flow ("Save my picks" then "Saved").

## Adding a value

A new color or size goes in `app/globals.css` and `lib/design-tokens.ts` with a contrast pair in `TEXT_PAIRS` or `UI_PAIRS`. Never inline.

## Exceptions (owner decision, 2026-12-03)

The original game cards (`components/game-card/*`) are restored as they were and are the only files allowed old colors, sizes and shadows (`KNOWN_OFFENDERS` in `tests/design-tokens.test.ts`). The Tailwind gray, red and green overrides in `app/globals.css` stay for them. Everything else uses the tokens.

## Bigger text and buttons: layout rules

- Every multi-column grid carries `easy:grid-cols-1` (tested; the welcome offer's two side-by-side previews and the original game cards are exempt).
- Secondary detail (pick split bars, "most you can gain", "up to N more", season history, the home trend chart, the analysis page's "Every game", leaderboard tiebreakers and max points) is folded behind `MoreDetails` (a word button, `aria-expanded`). `/trends` keeps its chart open.
- Always on: no icon-only buttons (the `icon` size is gone), the desktop rail shows each label under its icon, no tooltip is needed to find anything.
