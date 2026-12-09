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
    const { error } = await new Resend(config.apiKey).emails.send({
      from: config.from,
      to: email.to,
      subject: email.subject,
      text: email.text,
      html: email.html,
      ...(email.attachments?.length ? { attachments: email.attachments } : {}),
      ...(config.replyTo ? { replyTo: config.replyTo } : {})
    });
    if (error) return { ok: false, error: `${error.name}: ${error.message}` };
    return { ok: true, provider: "resend" };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
