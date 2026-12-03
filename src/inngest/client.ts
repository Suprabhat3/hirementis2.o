import "server-only";

import { Inngest } from "inngest";

/**
 * Background jobs (IMPLEMENTATION_PLAN.md § 9).
 *
 * Locally this talks to the Inngest dev server (`pnpm dev:inngest`), which
 * needs no account or keys. In production it uses Inngest Cloud with
 * INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY. Setting INNGEST_DEV in .env
 * overrides the choice either way.
 */
export const inngest = new Inngest({
  id: "hirementis",
  ...(process.env.INNGEST_DEV === undefined ? { isDev: process.env.NODE_ENV !== "production" } : {}),
});
