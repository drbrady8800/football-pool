import type { NextClerkProviderProps } from "@clerk/nextjs/types";

// The Clerk dashboard's app name is "George's Football Pool"; the site is "Big George's Football Pool".
// Sign-in and sign-up headings say the full name here so the two always match.
const NAME = "Big George's Football Pool";

export const clerkLocalization: NextClerkProviderProps["localization"] = {
  signIn: { start: { title: `Sign in to ${NAME}`, titleCombined: `Continue to ${NAME}` } },
  signUp: { start: { title: `Create your account for ${NAME}`, titleCombined: `Continue to ${NAME}` } }
};
