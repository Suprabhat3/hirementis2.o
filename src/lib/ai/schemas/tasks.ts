import { z } from "zod";

export const personalTaskSchema = z.object({
  type: z.enum(["PROJECT", "WRITTEN", "PRACTICE"]),
  title: z.string(),
  brief: z.string().describe("Markdown. Speak to the learner as 'you'."),
  steps: z.array(z.string()),
  checklist: z.array(z.string()).describe("What a reviewer checks. Empty for WRITTEN."),
  estMinutes: z.number(),
});

/** Output of task.personal: tasks written for one user and one roadmap item (IMPLEMENTATION_PLAN.md § 5.7). */
export const personalTasksSchema = z.object({
  tasks: z.array(personalTaskSchema).describe("1 to 3 tasks. At most one PROJECT."),
});

export type PersonalTask = z.infer<typeof personalTasksSchema>["tasks"][number];

/** Task.content for a personal task. */
export type PersonalTaskContent = PersonalTask & { promptVersion: string };

export const taskGradeSchema = z.object({
  score: z.number().describe("A score between 0 and 1."),
  summary: z.string(),
  strengths: z.array(z.string()),
  improvements: z.array(z.object({ point: z.string(), how: z.string() })),
  checklist: z.array(z.object({ item: z.string(), met: z.boolean(), note: z.string() })),
});

export type TaskGrade = z.infer<typeof taskGradeSchema>;

export const adaptationSchema = z.object({
  reason: z.string(),
  tasks: z.array(personalTaskSchema).describe("One or two short follow-up tasks."),
});
