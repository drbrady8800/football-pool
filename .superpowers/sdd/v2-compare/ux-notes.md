# Compare: UX diagnosis (before)

Screens: `before/375-two.png` (Owen vs Drugan), `before/1280-three.png` (Owen vs Drugan, Kathleen), `/compare?year=2025`.

## What a first-time family member asks, and what the page answers

| Question | Today |
|---|---|
| Who's ahead? | Answered, but only in the per-opponent card ("Drugan leads you by 1"). Good sentence, buried among cards of uneven height. |
| Where do we differ? | Not answered. The 31-row table mixes agreements and differences; you have to scan every row for the word "Different". No count anywhere. |
| What does this highlight mean? | Nothing on the page says. The "highlight" is `bg-muted` (`#F3F4F6`), the same grey as the page, and the table box has no fill. Result: differing rows are an even grey, while *agreeing* rows render half white (sticky game column, `bg-card`) and half page-grey (pick cells, transparent). The eye reads the agreeing rows as the highlighted ones. The intended highlight is effectively inverted. |
| Why this order? | Unexplained. "Still to play" then "Finished", each by kickoff date. A 1-pt bowl you agreed on sits above a 4-pt playoff game you differ on; the first finished rows are December First Round games, not the ones that moved the gap. |
| Who gained on a finished game? | You infer it from small check/X icons per cell (icon only for sighted users; `sr-only` "won/lost" for screen readers). No words, no "Owen +1". |
| Is my pick still alive? | Not shown: an eliminated team in a pending playoff game looks exactly like a live pick. |

## Every unclear label, color or highlight

- "Different" (under the game name): with 3 players it means "someone differs", not who from whom.
- Row grey (`bg-muted` when `differs`): see above; invisible/inverted against the page grey, no legend.
- Check (turf) / X (miss) icons: colour + glyph, no word; "won/lost" reads as the team result, not "your pick was right".
- "Owen (you)": "you" is whoever is in "Compare as", even when signed out.
- "3 pts" under the game: points for a right pick; never says so.
- "Still to play" / "Finished": section bars in `bg-muted`, same grey as the row highlight.
- "Most you can gain on Drugan: 11 pts": a total over all remaining games, not only the differing ones.
- Game names truncated ("SERVPRO First Respo...") with no way to read the rest.

## Ordering logic (lib/compare.ts `compareRows`)

Rows = games either chosen player picked. Pending first, then final; each group by kickoff time ascending. `differs` = more than one distinct pick value (a "No pick" counts as a value). No weighting by points, no separation of agreements.

## Mobile layout (375)

- The table scrolls sideways inside its box: at 375 you see your own column and a sliver of the opponent's (`before/375-two.png`). With three players, two columns are off-screen, so the comparison itself is hidden on a phone.
- The inverted highlight is plain here: agreeing rows show a white game cell beside grey pick cells; differing rows are all grey.
- 31 rows of ~60px each before you reach the end; the differing ones are not grouped.
- Easy mode: same table, bigger, so even more sideways scrolling.

## Redesign (what changed)

1. Answer first: one card per opponent with the standing sentence plus "You and Drugan agree on 21 of 33 games. You differ on 12. 2 are still to play, worth up to 7 pts. On the 10 finished, you gained 4 pts and Drugan gained 5 pts." The pass plan ("You need", "Try it in What if") stays in the same card.
2. "Still to play, where you differ": most points first, then by date. Each row says "Worth 3 pts to whoever is right" and marks a pick that can no longer score with the word "Out".
3. "Finished, where you differ": most points first; each row says who gained ("Owen gained 1 pt", "Nobody scored").
4. "Same picks": closed behind a "Show the N games" button (aria-expanded); captioned "These can't change the gap."
5. Each pick is labelled with the player's name (column header on wide screens, name beside the pick on phones and in easy mode), with "Right" + check / "Wrong" + X / "No pick" / "Out" words. No colour-only meaning; no row tint at all; the only colour chip (goldenrod "4 pts at stake") carries its meaning in words.
6. No wide table: rows are a grid on wide screens and stacked (name, then pick) on phones and in easy mode; no sideways scrolling.
7. Empty state when no one is chosen: "Choose someone to compare with." Picks stay hidden before lock (unchanged gating).
