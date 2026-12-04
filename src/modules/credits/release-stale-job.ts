import "server-only";

import { inngest } from "@/inngest/client";

import { releaseStaleReservations } from "./service";

/**
 * `credits/release-stale` (IMPLEMENTATION_PLAN.md § 9): every hour, give back
 * credits that were reserved but never charged or refunded, so a crashed job
 * can't keep someone's credit forever.
 */
export const releaseStaleCreditsJob = inngest.createFunction(
  { id: "credits-release-stale", triggers: [{ cron: "TZ=UTC 15 * * * *" }] },
  async ({ step }) => {
    const released = await step.run("release", () => releaseStaleReservations());
    return { released };
  },
);
