import type { NextClerkProviderProps } from "@clerk/nextjs/types";

export const clerkAppearance: NextClerkProviderProps["appearance"] = {
  options: {
    elevation: "flush",
    logoPlacement: "outside",
    socialButtonsPlacement: "bottom",
    socialButtonsVariant: "blockButton"
  },
  variables: {
    colorPrimary: "#1F3FA0",
    colorPrimaryForeground: "#FFFFFF",
    colorBackground: "#FFFFFF",
    colorForeground: "#020817",
    colorMutedForeground: "#64748B",
    colorBorder: "#64748B",
    colorRing: "#1F3FA0",
    colorDanger: "#B91C1C",
    borderRadius: "0.5rem",
    fontFamily: "inherit"
  },
  // Clerk draws the input border at 11% opacity (about 1.1:1 on white); WCAG 1.4.11 needs 3:1, so the outline is opaque.
  // Selectors mirror Clerk's own so they win on specificity; focus keeps the 4px pen ring.
  elements: {
    formFieldInput: {
      "&[data-variant='default'], &[data-variant='default']:hover": { boxShadow: "0 0 0 1px #64748B" },
      "&[data-variant='default']:focus-within": { boxShadow: "0 0 0 1px #1F3FA0, 0 0 0 4px #1F3FA0" },
      "&[data-variant='default'][data-feedback='error'], &[data-variant='default'][data-feedback='error']:hover": {
        boxShadow: "0 0 0 1px #B91C1C"
      },
      "&[data-variant='default'][data-feedback='error']:focus-within": { boxShadow: "0 0 0 1px #B91C1C, 0 0 0 4px #1F3FA0" }
    }
  }
};
