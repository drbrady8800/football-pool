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
  }
};
