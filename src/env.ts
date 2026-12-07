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
      // Optional: without it, AI features report "not available" (see src/lib/ai/client.ts).
      OPENAI_API_KEY: z.string().min(1).optional(),
      VAPI_PRIVATE_KEY: z.string().min(1).optional(),
      VAPI_ORG_ID: z.uuid().optional(),
      VAPI_WEBHOOK_SECRET: z.string().min(1).optional(),
      VAPI_CREDENTIAL_ID: z.uuid().optional(),
      VAPI_SERVER_URL: z.url({ protocol: /^https$/ }).optional(),
      VAPI_ASSISTANT_ENV: z.string().regex(/^[a-z0-9-]{1,18}$/).optional(),
      // Optional: without both, file uploads report "not available" (see src/lib/storage.ts).
      IMAGEKIT_PRIVATE_KEY: z.string().min(1).optional(),
      IMAGEKIT_URL_ENDPOINT: z.url({ protocol: /^https$/ }).optional(),
      // Only needed against Inngest Cloud. Local development uses the Inngest dev server.
      INNGEST_EVENT_KEY: z.string().min(1).optional(),
      INNGEST_SIGNING_KEY: z.string().min(1).optional(),
    },
    experimental__runtimeEnv: process.env,
    emptyStringAsUndefined: true,
  });
}

let serverEnv: ReturnType<typeof readServerEnv> | undefined;

export function getServerEnv() {
  return (serverEnv ??= readServerEnv());
}
