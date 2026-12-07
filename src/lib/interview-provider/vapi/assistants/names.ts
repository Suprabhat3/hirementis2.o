import type { InterviewLength, PracticeType } from "@/modules/interviews/config";

export function assistantName(environment: string, type: PracticeType, length: InterviewLength) {
  return `hm-${environment}-${type.toLowerCase()}-${length}`;
}

/**
 * The assistant namespace: VAPI_ASSISTANT_ENV, else the Vercel environment, else "development".
 * NODE_ENV isn't used, so a local `next start` doesn't pick up the production assistants.
 */
export function assistantEnvironment() {
  return process.env.VAPI_ASSISTANT_ENV || process.env.VERCEL_ENV || "development";
}
