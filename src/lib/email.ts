import "server-only";

import type { ReactElement } from "react";
import { Resend } from "resend";

import { getServerEnv } from "@/env";
import { warnOnce } from "@/lib/warn-once";

let resend: Resend | undefined;

/** True when both RESEND_API_KEY and AUTH_EMAIL_FROM are set. */
export function isEmailConfigured() {
  const env = getServerEnv();
  return Boolean(env.RESEND_API_KEY && env.AUTH_EMAIL_FROM);
}

/**
 * Send an email through Resend. When email is not configured, this warns once
 * on the server and returns without sending, so auth flows keep working
 * (users just don't receive the message).
 */
export async function sendEmail({
  to,
  subject,
  react,
  headers,
}: {
  to: string;
  subject: string;
  react: ReactElement;
  /** Extra headers, e.g. List-Unsubscribe for reminder emails. */
  headers?: Record<string, string>;
}) {
  const env = getServerEnv();
  if (!env.RESEND_API_KEY || !env.AUTH_EMAIL_FROM) {
    warnOnce(
      "email",
      "[email] RESEND_API_KEY or AUTH_EMAIL_FROM is not set, so emails are skipped. Set both in .env to send them.",
    );
    return;
  }

  resend ??= new Resend(env.RESEND_API_KEY);

  const { error } = await resend.emails.send({
    from: env.AUTH_EMAIL_FROM,
    to,
    subject,
    react,
    headers,
  });

  if (error) throw new Error(`Resend rejected the email (${error.name}).`);
}
