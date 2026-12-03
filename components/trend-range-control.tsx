"use client"

import { format } from "date-fns"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { sliceTimeline, type RangeRow, type TrendRange } from "@/lib/trend-range"
import { TIEBREAK_ROW_ID } from "@/lib/scoring"

type ControlRow = RangeRow & { game: string }

const PRESETS = [
  { value: "all", label: "All" },
  { value: "cfp", label: "CFP only" },
  { value: "last7", label: "Last 7 days" }
] as const

const day = (row: ControlRow) => format(new Date(row.gameDate), "MMM d")

export function TrendRangeControl({ rows, range, onChange }: { rows: ControlRow[]; range: TrendRange; onChange: (r: TrendRange) => void }) {
  const games = rows.filter((r) => r.gameId !== TIEBREAK_ROW_ID)
  const visible = sliceTimeline(rows, range).filter((r) => r.gameId !== TIEBREAK_ROW_ID)
  const first = visible[0]
  const last = visible.at(-1)
  // Ending on the last game keeps the tie breaker row, so the chart still ends at the leaderboard totals
  const endId = (id: string) => (id === games.at(-1)?.gameId && rows.length > games.length ? TIEBREAK_ROW_ID : id)
  const hasCfp = games.some((r) => r.isCfp)

  const summary =
    first && last
      ? `Showing ${visible.length} ${visible.length === 1 ? "game" : "games"}, ${day(first)}${first === last ? "" : ` to ${day(last)}`}`
      : "No games to show"

  const options = games.map((r) => (
    <SelectItem key={r.gameId} value={r.gameId}>
      {day(r)}, {r.game}
    </SelectItem>
  ))

  return (
    <div className="flex flex-col gap-3">
      <ToggleGroup
        type="single"
        aria-label="Games shown"
        value={range.preset === "custom" ? "" : range.preset}
        // Radix sends "" when the selected item is tapped again; keep the preset
        onValueChange={(v) => v && onChange({ preset: v as "all" | "cfp" | "last7" })}
        className="w-full gap-0 overflow-hidden rounded-control border sm:w-fit"
      >
        {PRESETS.map((p) => (
          <ToggleGroupItem
            key={p.value}
            value={p.value}
            disabled={p.value === "cfp" && !hasCfp}
            className="h-auto min-h-11 flex-1 whitespace-nowrap rounded-none px-3 sm:px-4 data-[state=on]:bg-primary data-[state=on]:font-bold data-[state=on]:text-primary-foreground sm:min-h-10"
          >
            {p.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="grid grid-cols-2 gap-2 sm:max-w-xl sm:gap-4 easy:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-1">
          <Label htmlFor="trend-from">From</Label>
          <Select
            value={first?.gameId ?? ""}
            onValueChange={(id) => onChange({ preset: "custom", fromGameId: id, toGameId: endId(last?.gameId ?? id) })}
          >
            <SelectTrigger id="trend-from"><SelectValue placeholder="First game" /></SelectTrigger>
            <SelectContent>{options}</SelectContent>
          </Select>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <Label htmlFor="trend-to">To</Label>
          <Select
            value={last?.gameId ?? ""}
            onValueChange={(id) => onChange({ preset: "custom", fromGameId: first?.gameId ?? id, toGameId: endId(id) })}
          >
            <SelectTrigger id="trend-to"><SelectValue placeholder="Last game" /></SelectTrigger>
            <SelectContent>{options}</SelectContent>
          </Select>
        </div>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">{summary}</p>
    </div>
  )
}
