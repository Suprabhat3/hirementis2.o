import { z } from "zod";

import { goalSchema } from "@/modules/goals/schemas";

/**
 * The "From a job description" form on Create my roadmap (IMPLEMENTATION_PLAN.md
 * § 5.11): the pasted post plus the same time fields as a role goal. Checked
 * the same way in the browser and in the server action.
 */

export const JOB_TEXT = { min: 200, max: 20_000 } as const;

export const jobGoalSchema = goalSchema.omit({ targetRole: true }).extend({
  rawText: z
    .string()
    .trim()
    .min(JOB_TEXT.min, "Paste the whole job description, including what the job involves and what it asks for.")
    .max(JOB_TEXT.max, "That’s longer than a job description usually is. Keep it under 20,000 characters."),
});

export type JobGoalInput = z.input<typeof jobGoalSchema>;
