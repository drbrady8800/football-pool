"use client"

import React from "react"
import { format } from "date-fns"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"

import { Skeleton } from "@/components/ui/skeleton"
import { ChartContainer, ChartTooltip } from "@/components/ui/chart"
import { cn } from "@/lib/utils"
import { useYear } from "@/lib/contexts/year-context"
import { useStandingsChart } from "@/lib/api/hooks/use-standings"
import { ErrorState } from "@/components/states/error-state"
import { useUsers } from "@/lib/api/hooks/use-users"
import { sliceTimeline, topPlayers, type TrendRange } from "@/lib/trend-range"
import { type StandingChartRow } from "@/lib/types"

interface PointsTrendProps {
  miniature?: boolean
  highlights?: (string | null)[] // slot array: a player keeps a slot, and so a color
  range?: TrendRange
}

const ALL: TrendRange = { preset: "all" }
const color = (slot: number) => `var(--chart-${slot + 1})`
const height = (miniature?: boolean) => (miniature ? "h-56 sm:h-80" : "h-72 sm:h-[28rem]")

function Swatch({ slot }: { slot: number }) {
  return <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: color(slot) }} />
}

function TrendTooltip({
  active,
  payload,
  slots,
  names
}: {
  active?: boolean
  payload?: { payload: StandingChartRow }[]
  slots: Map<string, number>
  names: Map<string, string>
}) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  const shown = [...slots.keys()].toSorted((a, b) => (row.points[b] ?? 0) - (row.points[a] ?? 0))
  return (
    <div className="flex max-w-64 flex-col gap-1 rounded-card border bg-card p-2 text-xs text-foreground">
      <p className="font-bold">{row.game}</p>
      <p className="text-muted-foreground">{format(new Date(row.gameDate), "EEE MMM d")}</p>
      {shown.map((id) => (
        <p key={id} className="flex items-center gap-2">
          <Swatch slot={slots.get(id)!} />
          <span className="min-w-0 flex-1 truncate">{names.get(id) ?? "Player"}</span>
          <span className="font-bold tabular-nums">{row.points[id] ?? 0}</span>
        </p>
      ))}
    </div>
  )
}

export default function PointsTrend({ miniature, highlights, range = ALL }: PointsTrendProps) {
  const { year } = useYear()
  const { data: rows = [], isLoading, isError, error } = useStandingsChart(year)
  const { data: users = [] } = useUsers(year)

  const names = React.useMemo(() => new Map(users.map((u) => [u.id, u.name])), [users])
  const visible = React.useMemo(() => sliceTimeline(rows, range), [rows, range])
  const slots = React.useMemo(() => {
    const chosen = highlights?.some((id) => id !== null) ? highlights : topPlayers(rows)
    const map = new Map<string, number>()
    chosen.forEach((id, slot) => id && map.set(id, slot))
    return map
  }, [highlights, rows])

  const allIds = React.useMemo(() => Object.keys(rows[0]?.points ?? {}), [rows])
  const domain = React.useMemo<[number, number]>(() => {
    const values = visible.flatMap((r) => Object.values(r.points))
    if (!values.length) return [0, 1]
    return [Math.max(0, Math.min(...values) - 1), Math.max(...values) + 1]
  }, [visible])
  const ticks = React.useMemo(() => {
    const seen = new Set<string>()
    return visible.filter((r) => {
      const d = format(new Date(r.gameDate), "yyyy-MM-dd")
      return !seen.has(d) && seen.add(d)
    }).map((r) => r.gameId)
  }, [visible])
  const dayOf = React.useMemo(() => new Map(visible.map((r) => [r.gameId, format(new Date(r.gameDate), "MMM d")])), [visible])

  if (isError) return <ErrorState message={error.message} />
  if (isLoading) return <Skeleton className={cn("w-full", height(miniature))} />
  if (!rows.length) return <p className="text-muted-foreground">The trend starts when the first game ends.</p>

  const last = visible.at(-1)
  const legend = [...slots.entries()].toSorted(([a], [b]) => (last?.points[b] ?? 0) - (last?.points[a] ?? 0))
  const grays = allIds.filter((id) => !slots.has(id))
  const single = visible.length === 1

  return (
    <div className="flex flex-col gap-3">
      <ChartContainer config={{}} className={cn("aspect-auto w-full", height(miniature))}>
        <LineChart accessibilityLayer data={visible} margin={{ left: 0, right: 12, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="gameId"
            ticks={ticks}
            tickFormatter={(id: string) => dayOf.get(id) ?? ""}
            interval="preserveStartEnd"
            minTickGap={24}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
          />
          <YAxis tickLine={false} axisLine={false} type="number" allowDecimals={false} domain={domain} width={32} />
          <ChartTooltip cursor={false} content={<TrendTooltip slots={slots} names={names} />} wrapperStyle={{ zIndex: 100 }} />
          {grays.map((id) => (
            <Line
              key={id}
              dataKey={(row: StandingChartRow) => row.points[id]}
              name={names.get(id)}
              type="linear"
              stroke="var(--chart-muted)"
              strokeWidth={1}
              dot={single ? { r: 2 } : false}
              activeDot={false}
              isAnimationActive={false}
            />
          ))}
          {[...slots.entries()].map(([id, slot]) => (
            <Line
              key={id}
              dataKey={(row: StandingChartRow) => row.points[id]}
              name={names.get(id)}
              type="linear"
              stroke={color(slot)}
              strokeWidth={2.5}
              dot={single ? { r: 4 } : false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ChartContainer>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {legend.map(([id, slot]) => (
          <li key={id} className="flex items-center gap-2">
            <Swatch slot={slot} />
            <span className="max-w-40 truncate">{names.get(id) ?? "Player"}</span>
            <span className="font-bold tabular-nums">{last?.points[id] ?? 0}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
