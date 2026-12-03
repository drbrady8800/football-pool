// How many points a game is worth. Bigger games get the goldenrod chip while
// they can still score; a one-point game is only outlined. `live={false}`
// drops the chip to plain text (finished, or a pick that is out).
export function PointsMarker({ value, live = true }: { value: number; live?: boolean }) {
  const label = `${value} ${value === 1 ? 'pt' : 'pts'}`;
  if (!live) return <span className="shrink-0 whitespace-nowrap text-xs font-bold tabular-nums text-muted-foreground">{label}</span>;
  const big = value >= 2;
  return (
    <span
      className={`inline-block shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-xs font-bold tabular-nums ${
        big ? 'bg-goldenrod text-ink' : 'border border-foreground/40 bg-card text-foreground'
      }`}
    >
      {label}
    </span>
  );
}
