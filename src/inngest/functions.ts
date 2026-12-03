import "server-only";

import { parseResumeJob } from "@/modules/resume/parse-job";

/** Every background function. Add new ones here so /api/inngest serves them. */
export const functions = [parseResumeJob];
