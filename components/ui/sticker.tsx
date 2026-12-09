import { cn } from "@/lib/utils";

// The one sticker style (die-cut: white outline, slight tilt, soft lift; see .sticker in globals.css).
// Only for first/last place, a bracket pick, the champion, empty states, sign-in and playoff seeds (SeedSticker, added at the owner's request, 2026-12-09). Never on buttons, forms, tables or other game card decoration.
const shapes = {
  crown: { d: "M3 8l4.5 4L12 4l4.5 8L21 8l-2 11H5z", fill: "fill-goldenrod" },
  bowl: { d: "M5 3h5v5h10c0 5-3 8-6 9v4H8v-4c-2-1-3-3-3-6z", fill: "fill-pen/15" },
  star: { d: "M12 2.5l2.9 6.3 6.8.8-5 4.7 1.4 6.8-6.1-3.4-6.1 3.4 1.4-6.8-5-4.7 6.8-.8z", fill: "fill-pen" },
  trophy: { d: "M6 3h12v6a6 6 0 0 1-5 5.9V18h3v3H8v-3h3v-3.1A6 6 0 0 1 6 9z", fill: "fill-goldenrod" }
} as const;

export type StickerVariant = keyof typeof shapes;

// Pass `label` when the sticker carries meaning on its own; otherwise it is decorative.
export function Sticker({ variant, label, size = "md", className }: { variant: StickerVariant; label?: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const { d, fill } = shapes[variant];
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("sticker", size === "sm" && "sticker-sm", size === "lg" && "sticker-lg", className)}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <path d={d} className={fill} />
    </svg>
  );
}

// A playoff team's CFP seed (1-12) on a goldenrod die-cut disc, read aloud as "Seed 5".
export function SeedSticker({ seed, className }: { seed: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("sticker sticker-seed", className)} role="img" aria-label={`Seed ${seed}`}>
      <circle cx="12" cy="12" r="9.5" className="fill-goldenrod" />
      <text x="12" y="12" textAnchor="middle" dominantBaseline="central" className="fill-ink font-extrabold tabular-nums" fontSize={seed > 9 ? 11.5 : 14}>
        {seed}
      </text>
    </svg>
  );
}
