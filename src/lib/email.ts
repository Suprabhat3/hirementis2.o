import "server-only";

import type { ReactElement } from "react";
import { Resend } from "resend";

import { getServerEnv } from "@/env";

let resend: Resend | undefined;
let warnedDisabled = false;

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
}: {
  to: string;
  subject: string;
  react: ReactElement;
}) {
  const env = getServerEnv();
  if (!env.RESEND_API_KEY || !env.AUTH_EMAIL_FROM) {
    if (!warnedDisabled) {
      warnedDisabled = true;
      console.warn(
        "[email] RESEND_API_KEY or AUTH_EMAIL_FROM is not set, so emails are skipped. Set both in .env to send them.",
      );
    }
    return;
  }

  resend ??= new Resend(env.RESEND_API_KEY);

  const { error } = await resend.emails.send({
    from: env.AUTH_EMAIL_FROM,
    to,
    subject,
    react,
  });

  if (error) throw new Error(`Resend rejected the email (${error.name}).`);
}
