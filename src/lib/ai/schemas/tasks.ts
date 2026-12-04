import { z } from "zod";

/** Output of task.personal: tasks written for one user and one roadmap item (IMPLEMENTATION_PLAN.md § 5.7). */
export const personalTasksSchema = z.object({
  tasks: z
    .array(
      z.object({
        type: z.enum(["PROJECT", "WRITTEN", "PRACTICE"]),
        title: z.string(),
        brief: z.string().describe("Markdown. Builds on their real stack, projects or goal. Speak to them as 'you'."),
        steps: z.array(z.string()),
        checklist: z.array(z.string()).describe("What a reviewer checks. Empty for WRITTEN."),
        estMinutes: z.number(),
      }),
    )
    .describe("1 to 3 tasks. At most one PROJECT."),
});

export type PersonalTask = z.infer<typeof personalTasksSchema>["tasks"][number];

/** Task.content for a personal task. */
export type PersonalTaskContent = PersonalTask & { promptVersion: string };
