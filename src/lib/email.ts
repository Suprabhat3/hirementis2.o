import "server-only";

import type { ReactElement } from "react";
import { Resend } from "resend";

import { getServerEnv } from "@/env";

let resend: Resend | undefined;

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
  resend ??= new Resend(env.RESEND_API_KEY);

  const { error } = await resend.emails.send({
    from: env.AUTH_EMAIL_FROM,
    to,
    subject,
    react,
  });

  if (error) throw new Error(`Resend rejected the email (${error.name}).`);
}
