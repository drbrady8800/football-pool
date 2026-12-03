import { contrastRatio } from "@/lib/contrast";

const INK = "#111827";
const WHITE = "#FFFFFF";

// Whichever of ink or white reads better on the team color.
export function readableInk(hex: string): typeof INK | typeof WHITE {
  try {
    return contrastRatio(hex, WHITE) > contrastRatio(hex, INK) ? WHITE : INK;
  } catch {
    return INK;
  }
}
