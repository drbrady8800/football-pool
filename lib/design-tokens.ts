// The color tokens as TS (Clerk, tests). app/globals.css holds the same values;
// tests/design-tokens.test.ts fails if they drift. Add a value to both, with a contrast pair.
export type ColorToken =
  | "ink" | "inkMuted" | "paper" | "chalk" | "pen" | "penInk" | "goldenrod" | "turf" | "miss"
  | "winWash" | "lossWash" | "drained" | "drainedInk" | "line" | "lineStrong"
  | "chart1" | "chart2" | "chart3" | "chart4" | "chart5" | "chartMuted";

export const colors: Record<ColorToken, string> = {
  ink: "#020817",
  inkMuted: "#475569",
  paper: "#FFFFFF",
  chalk: "#F1F5F9",
  pen: "#1F3FA0",
  penInk: "#FFFFFF",
  goldenrod: "#F4C542",
  turf: "#15803D",
  miss: "#B91C1C",
  winWash: "#C8F1D7",
  lossWash: "#F8C6C5",
  drained: "#E2E8F0",
  drainedInk: "#334155",
  line: "#E2E8F0",
  lineStrong: "#64748B",
  chart1: "#257DE0",
  chart2: "#F47230",
  chart3: "#00B894",
  chart4: "#F2A600",
  chart5: "#EE7FAC",
  chartMuted: "#CBD5E1"
};

// Only where "bigger text and buttons" differs from normal.
export const easyColors: Partial<Record<ColorToken, string>> = {
  inkMuted: "#334155",
  turf: "#14532D",
  miss: "#991B1B",
  lineStrong: "#475569"
};

export const cssVar: Record<ColorToken, string> = {
  ink: "--ink",
  inkMuted: "--ink-muted",
  paper: "--paper",
  chalk: "--chalk",
  pen: "--pen",
  penInk: "--pen-ink",
  goldenrod: "--goldenrod",
  turf: "--turf",
  miss: "--miss",
  winWash: "--win-wash",
  lossWash: "--loss-wash",
  drained: "--drained",
  drainedInk: "--drained-ink",
  line: "--line",
  lineStrong: "--line-strong",
  chart1: "--chart-1",
  chart2: "--chart-2",
  chart3: "--chart-3",
  chart4: "--chart-4",
  chart5: "--chart-5",
  chartMuted: "--chart-muted"
};

// Text on background: AA in normal mode, AAA in easy mode.
export const TEXT_PAIRS: [ColorToken, ColorToken][] = [
  ["ink", "paper"], ["ink", "chalk"],
  ["inkMuted", "paper"], ["inkMuted", "chalk"],
  ["pen", "paper"], ["pen", "chalk"],
  ["turf", "paper"], ["turf", "chalk"],
  ["miss", "paper"], ["miss", "chalk"],
  ["ink", "winWash"], ["ink", "lossWash"],
  ["drainedInk", "drained"],
  ["ink", "goldenrod"],
  ["penInk", "pen"], ["penInk", "miss"], ["penInk", "turf"]
];

// Borders and focus on background: 3:1.
export const UI_PAIRS: [ColorToken, ColorToken][] = [
  ["lineStrong", "paper"], ["lineStrong", "chalk"],
  ["pen", "paper"], ["pen", "chalk"]
];
