import { Instrument_Sans } from "next/font/google";

// One family for everything. The wdth axis gives titles their narrower setting; weight 400-700 is variable.
export const instrument = Instrument_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--font-instrument", display: "swap" });
