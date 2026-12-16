import "server-only";

import { Resend } from "resend";

import { emailConfig } from "@/lib/server/email/config";

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: string; contentId: string }[]; // inline images, base64
};
export type SendResult = { ok: true; provider: "log" | "resend" } | { ok: false; error: string };

let warned = false;

const RATE_LIMIT_RETRIES = 4;
const RATE_LIMIT_WAIT_MS = 1000;
export const isRateLimited = (error: { name?: string; statusCode?: number | null }) =>
  error.name === "rate_limit_exceeded" || error.statusCode === 429;

// Never throws: a failed send is reported in the result so callers can log it and move on.
export async function sendEmail(email: OutgoingEmail): Promise<SendResult> {
  const config = emailConfig(process.env);
  if (config.warning && !warned) {
    warned = true;
    console.warn(config.warning);
  }
  if (config.provider === "log") {
    // Full body only off Vercel (local dev); on a deployed site, keep player emails and picks out of the logs.
    const to = email.to.replace(/^(.).*@/, "$1***@");
    console.info(process.env.VERCEL ? `[email:log] to=${to} subject="${email.subject}"` : `[email:log] to=${email.to} subject="${email.subject}"\n${email.text}`);
    return { ok: true, provider: "log" };
  }
  try {
    const resend = new Resend(config.apiKey);
    // Resend allows about 2 requests a second: a burst (the admin backfill) gets rate_limit_exceeded, so wait and try again.
    for (let attempt = 0; ; attempt++) {
      const { error } = await resend.emails.send({
        from: config.from,
        to: email.to,
        subject: email.subject,
        text: email.text,
        html: email.html,
        ...(email.attachments?.length ? { attachments: email.attachments } : {}),
        ...(config.replyTo ? { replyTo: config.replyTo } : {})
      });
      if (!error) return { ok: true, provider: "resend" };
      if (!isRateLimited(error) || attempt >= RATE_LIMIT_RETRIES) return { ok: false, error: `${error.name}: ${error.message}` };
      await new Promise((resolve) => setTimeout(resolve, RATE_LIMIT_WAIT_MS * (attempt + 1)));
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
