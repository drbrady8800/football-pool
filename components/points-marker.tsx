// How many points a game is worth. Bigger games get the goldenrod chip; a
// one-point game is only outlined so the bigger ones stand out.
export function PointsMarker({ value }: { value: number }) {
  const big = value >= 2;
  return (
    <span
      className={`inline-block shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-xs font-bold tabular-nums ${
        big ? 'bg-goldenrod text-gray-950' : 'border border-border bg-transparent text-foreground'
      }`}
    >
      {value} {value === 1 ? 'pt' : 'pts'}
    </span>
  );
}
