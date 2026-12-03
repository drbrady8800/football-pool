import type { NextClerkProviderProps } from "@clerk/nextjs/types";
import { colors, easyColors } from "@/lib/design-tokens";

export function clerkAppearance(easy: boolean): NextClerkProviderProps["appearance"] {
  const c = easy ? { ...colors, ...easyColors } : colors;
  return {
    options: {
      elevation: "flush",
      logoPlacement: "outside",
      socialButtonsPlacement: "bottom",
      socialButtonsVariant: "blockButton"
    },
    variables: {
      colorPrimary: c.pen,
      colorPrimaryForeground: c.penInk,
      colorBackground: c.paper,
      colorForeground: c.ink,
      colorMutedForeground: c.inkMuted,
      colorBorder: c.lineStrong,
      colorRing: c.pen,
      colorDanger: c.miss,
      borderRadius: "0.5rem",
      fontFamily: "inherit"
    },
    // Clerk draws the input border at 11% opacity (about 1.1:1 on white); WCAG 1.4.11 needs 3:1, so the outline is opaque.
    // Selectors mirror Clerk's own so they win on specificity; focus keeps the 4px pen ring.
    elements: {
      // 44px (56px in easy mode) touch targets
      formFieldInput__identifier: { minHeight: "var(--tap)" },
      formFieldInput: {
        minHeight: "var(--tap)",
        "&[data-variant='default'], &[data-variant='default']:hover": { boxShadow: `0 0 0 1px ${c.lineStrong}` },
        "&[data-variant='default']:focus-within": { boxShadow: `0 0 0 1px ${c.pen}, 0 0 0 4px ${c.pen}` },
        "&[data-variant='default'][data-feedback='error'], &[data-variant='default'][data-feedback='error']:hover": {
          boxShadow: `0 0 0 1px ${c.miss}`
        },
        "&[data-variant='default'][data-feedback='error']:focus-within": { boxShadow: `0 0 0 1px ${c.miss}, 0 0 0 4px ${c.pen}` }
      },
      formButtonPrimary: { minHeight: "var(--tap)" },
      socialButtonsBlockButton: { minHeight: "var(--tap)" },
      footerActionLink: { minHeight: "var(--tap)", display: "inline-flex", alignItems: "center" }
    }
  };
}
