// The color tokens as TS (Clerk, tests). app/globals.css holds the same values;
// tests/design-tokens.test.ts fails if they drift. Add a value to both, with a contrast pair.
export type ColorToken =
  | "ink" | "inkMuted" | "paper" | "chalk" | "pen" | "penInk" | "goldenrod" | "turf" | "miss"
  | "drained" | "drainedInk" | "line" | "lineStrong"
  | "chart1" | "chart2" | "chart3" | "chart4" | "chart5" | "chartMuted";

export const colors: Record<ColorToken, string> = {
  ink: "#111827",
  inkMuted: "#4B5563",
  paper: "#FFFFFF",
  chalk: "#F3F4F6",
  pen: "#1E3FAE",
  penInk: "#FFFFFF",
  goldenrod: "#F4C542",
  turf: "#15803D",
  miss: "#B91C1C",
  drained: "#E5E7EB",
  drainedInk: "#374151",
  line: "#E5E7EB",
  lineStrong: "#6B7280",
  chart1: "#2F5BD3",
  chart2: "#D9622B",
  chart3: "#0E8A8A",
  chart4: "#A87700",
  chart5: "#B0428F",
  chartMuted: "#D1D5DB"
};

// Only where "bigger text and buttons" differs from normal.
export const easyColors: Partial<Record<ColorToken, string>> = {
  inkMuted: "#374151",
  turf: "#14532D",
  miss: "#991B1B",
  lineStrong: "#4B5563"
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
  ["drainedInk", "drained"],
  ["ink", "goldenrod"],
  ["penInk", "pen"], ["penInk", "miss"], ["penInk", "turf"]
];

// Borders and focus on background: 3:1.
export const UI_PAIRS: [ColorToken, ColorToken][] = [
  ["lineStrong", "paper"], ["lineStrong", "chalk"],
  ["pen", "paper"], ["pen", "chalk"]
];
