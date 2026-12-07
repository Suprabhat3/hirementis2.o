import "server-only";

import { getServerEnv } from "@/env";
import type { InterviewProvider } from "./types";
import { VapiProvider } from "./vapi/adapter";

let provider: InterviewProvider | undefined;

export function getInterviewProvider(): InterviewProvider | null {
  const env = getServerEnv();
  if (!env.VAPI_PRIVATE_KEY || !env.VAPI_ORG_ID || !env.VAPI_WEBHOOK_SECRET ||
      !env.VAPI_CREDENTIAL_ID || !env.VAPI_SERVER_URL) return null;

  return provider ??= new VapiProvider({
    privateKey: env.VAPI_PRIVATE_KEY,
    orgId: env.VAPI_ORG_ID,
    webhookSecret: env.VAPI_WEBHOOK_SECRET,
    origins: allowedOrigins(env.BETTER_AUTH_URL),
  });
}

/** The app's own origin, plus this Vercel deployment's URLs so preview deployments can start calls. */
function allowedOrigins(appUrl: string) {
  const hosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean);
  return [...new Set([new URL(appUrl).origin, ...hosts.map((host) => `https://${host}`)])];
}
