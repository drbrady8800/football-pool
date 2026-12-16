import test from "node:test";
import assert from "node:assert/strict";
import { emailConfig } from "@/lib/server/email/config";

const FROM = "George's Football Pool <picks@georgesfootballpool.com>";

test("defaults to log with the pool sender", () => {
  const c = emailConfig({});
  assert.equal(c.provider, "log");
  assert.equal(c.from, FROM);
  assert.equal(c.replyTo, null);
  assert.equal(c.warning, null);
});

test("resend with a key", () => {
  const c = emailConfig({ EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_x", EMAIL_REPLY_TO: "a@b.c" });
  assert.equal(c.provider, "resend");
  assert.ok(c.provider === "resend" && c.apiKey === "re_x");
  assert.equal(c.replyTo, "a@b.c");
});

test("resend without a key falls back to log with a warning", () => {
  const c = emailConfig({ EMAIL_PROVIDER: "resend" });
  assert.equal(c.provider, "log");
  assert.notEqual(c.warning, null);
});

test("an unknown provider falls back to log with a warning", () => {
  const c = emailConfig({ EMAIL_PROVIDER: "carrier-pigeon" });
  assert.equal(c.provider, "log");
  assert.notEqual(c.warning, null);
});

test("Resend rate-limit errors are recognised so a burst of receipts retries", async () => {
  const { isRateLimited } = await import("@/lib/server/email/send");
  assert.ok(isRateLimited({ name: "rate_limit_exceeded" }));
  assert.ok(isRateLimited({ name: "other", statusCode: 429 }));
  assert.ok(!isRateLimited({ name: "validation_error", statusCode: 422 }));
});
