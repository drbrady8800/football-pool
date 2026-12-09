// Pure: reads the email settings from an env object. Kept free of "server-only" so tests can import it;
// only lib/server/email/send.ts reads process.env and calls it.
export type EmailConfig =
  | { provider: "log"; from: string; replyTo: string | null; warning: string | null }
  | { provider: "resend"; apiKey: string; from: string; replyTo: string | null; warning: null };

export const DEFAULT_FROM = "George's Football Pool <picks@georgesfootballpool.com>";

export function emailConfig(env: Record<string, string | undefined>): EmailConfig {
  const from = env.EMAIL_FROM?.trim() || DEFAULT_FROM;
  const replyTo = env.EMAIL_REPLY_TO?.trim() || null;
  const provider = env.EMAIL_PROVIDER?.trim().toLowerCase() || "log";
  if (provider === "log") return { provider: "log", from, replyTo, warning: null };
  if (provider === "resend") {
    const apiKey = env.RESEND_API_KEY?.trim();
    if (apiKey) return { provider: "resend", apiKey, from, replyTo, warning: null };
    return { provider: "log", from, replyTo, warning: "EMAIL_PROVIDER is resend but RESEND_API_KEY is not set; emails are only logged." };
  }
  return { provider: "log", from, replyTo, warning: `Unknown EMAIL_PROVIDER "${provider}"; emails are only logged.` };
}
