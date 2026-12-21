"use client"

import React from "react"
import { Card, CardContent } from "@/components/ui/card"
import { PageShell, PageHeading } from "@/components/page"
import { Label } from "@/components/ui/label"
import PointsTrend from "@/components/points-trend"
import MultiSelect from "@/components/multi-select"
import { TrendRangeControl } from "@/components/trend-range-control"
import { useYear } from "@/lib/contexts/year-context"
import { labelPlayer } from "@/lib/players"
import { useUsers } from "@/lib/api/hooks/use-users"
import { useStandingsChart } from "@/lib/api/hooks/use-standings"
import { assignSlots, HIGHLIGHT_SLOTS, topPlayers, type TrendRange } from "@/lib/trend-range"

const NO_SLOTS: (string | null)[] = Array(HIGHLIGHT_SLOTS).fill(null)

// Remounted per year, so the range and highlights reset when the season changes.
function Trends({ year }: { year: number }) {
  const { data: users = [] } = useUsers(year)
  const { data: rows = [] } = useStandingsChart(year)
  const [slots, setSlots] = React.useState<(string | null)[]>(NO_SLOTS)
  const [range, setRange] = React.useState<TrendRange>({ preset: "all" })

  const players = React.useMemo(() => users.map((user) => ({ value: user.id, label: labelPlayer(user.name, user.isHidden) })), [users])
  const known = React.useMemo(() => new Set(users.map((u) => u.id)), [users])
  const chosen = slots.map((id) => (id !== null && known.has(id) ? id : null))
  // With none chosen (initially, or after clearing), the season's top five
  const effective: (string | null)[] = chosen.some(Boolean) ? chosen : [...topPlayers(rows), ...NO_SLOTS].slice(0, HIGHLIGHT_SLOTS)
  const selected = effective.filter((id): id is string => id !== null)

  return (
    <PageShell>
      <PageHeading
        title="Standings over time"
        actions={
        <div className="flex w-full min-w-0 flex-col gap-1 md:max-w-xl easy:md:max-w-none easy:lg:max-w-xl">
          <Label htmlFor="highlight-players">Highlight up to five players</Label>
          <MultiSelect
            id="highlight-players"
            max={HIGHLIGHT_SLOTS}
            placeholder="Select players..."
            selected={selected}
            options={players}
            onChange={(ids) => setSlots(assignSlots(effective, ids))}
          />
        </div>
        }
      />
      <Card>
      <CardContent className="flex flex-col gap-6 pt-4 sm:pt-6">
        <TrendRangeControl rows={rows} range={range} onChange={setRange} />
        <PointsTrend highlights={effective} range={range} />
      </CardContent>
    </Card>
    </PageShell>
  )
}

export default function StatsPage() {
  const { year } = useYear()
  return <Trends key={year} year={year} />
}
