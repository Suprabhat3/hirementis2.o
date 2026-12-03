import "server-only";

import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

function readServerEnv() {
  return createEnv({
    server: {
      DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
      BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }).refine(
        (value) => value.replace(/\/$/, "") === new URL(value).origin,
        "Use the application origin without a path, query, or credentials.",
      ),
      BETTER_AUTH_SECRET: z.string().min(32),
      AUTH_CLIENT_IP_HEADER: z.string().regex(/^[a-zA-Z0-9-]+$/).optional(),
      // Optional: without both, emails are skipped with a warning (see src/lib/email.ts).
      RESEND_API_KEY: z.string().min(1).optional(),
      AUTH_EMAIL_FROM: z.string().min(1).optional(),
      GOOGLE_CLIENT_ID: z.string().min(1).optional(),
      GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    },
    experimental__runtimeEnv: process.env,
    emptyStringAsUndefined: true,
  });
}

let serverEnv: ReturnType<typeof readServerEnv> | undefined;

export function getServerEnv() {
  return (serverEnv ??= readServerEnv());
}
