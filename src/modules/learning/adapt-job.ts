import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { inngest } from "@/inngest/client";
import { taskGraded } from "@/inngest/events";
import { AiOutputError, AiUnavailableError, runStructured } from "@/lib/ai";
import { roadmapAdaptPrompt } from "@/lib/ai/prompts/roadmap-adapt";
import { adaptationSchema, personalTaskSchema, taskGradeSchema } from "@/lib/ai/schemas/tasks";
import { getDatabase } from "@/lib/db";
import { DAILY_LIMITS } from "@/modules/credits/plans";

import { ADAPT, DAY_MS } from "./config";
import { lockActiveItem } from "./progress";
import { TASK_XP } from "./tasks";

function findFailedAttempt(db: Prisma.TransactionClient, attemptId: string, userId: string) {
  return db.taskAttempt.findFirst({
    where: {
      id: attemptId,
      userId,
      passed: false,
      score: { not: null },
      task: {
        type: { in: ["QUIZ", "WRITTEN", "PRACTICE", "PROJECT"] },
        // A failed retake of a task they've already passed needs no follow-up.
        status: { not: "COMPLETED" },
        roadmapItem: { status: { in: ["IN_PROGRESS", "COMPLETED"] }, roadmap: { userId, status: "ACTIVE" } },
      },
    },
    select: {
      id: true,
      feedback: true,
      task: {
        select: {
          id: true,
          type: true,
          content: true,
          libraryUnit: { select: { title: true } },
          roadmapItem: {
            select: { id: true, why: true, roadmap: { select: { goal: { select: { targetRole: true, notes: true } } } } },
          },
        },
      },
    },
  });
}

async function remainingFollowUps(db: Prisma.TransactionClient, itemId: string, taskId: string) {
  // Join through the causing attempt to dedupe across all retries of the same task.
  const [row] = await db.$queryRaw<{ adapted: boolean }[]>`
    SELECT EXISTS (
      SELECT 1
      FROM "Task" AS followup
      JOIN "TaskAttempt" AS attempt ON attempt.id = followup."adaptedFromId"
      WHERE followup."roadmapItemId" = ${itemId} AND attempt."taskId" = ${taskId}
    ) AS adapted
  `;
  if (row?.adapted) return 0;
  const existing = await db.task.count({ where: { roadmapItemId: itemId, required: false } });
  return Math.max(0, ADAPT.maxFollowUpsPerItem - existing);
}

function missedQuestions(feedback: Prisma.JsonValue) {
  if (!feedback || typeof feedback !== "object" || !("questions" in feedback) || !Array.isArray(feedback.questions)) return [];
  return feedback.questions.filter((question) =>
    question && typeof question === "object" && "correct" in question && question.correct === false);
}

export const adaptTaskJob = inngest.createFunction(
  {
    id: "adapt-task",
    triggers: [taskGraded],
    retries: 3,
    concurrency: { key: "event.data.userId", limit: 1 },
  },
  async ({ event, step }) => {
    const { attemptId, userId } = event.data;

    // Inngest limits concurrent steps. Keeping generation and insertion in the
    // same step lets the next run see the saved follow-ups before spending AI.
    return step.run("adapt-failed-attempt", async () => {
      const db = getDatabase();
      const attempt = await findFailedAttempt(db, attemptId, userId);
      if (!attempt) return { created: 0 };
      const { task } = attempt;
      const item = task.roadmapItem;
      const capacity = await remainingFollowUps(db, item.id, task.id);
      if (!capacity) return { created: 0 };
      const used = await db.aiUsage.count({
        where: { userId, feature: "roadmap.adapt", createdAt: { gte: new Date(Date.now() - DAY_MS) } },
      });
      if (used >= DAILY_LIMITS.adaptations) return { created: 0 };

      const quiz = task.type === "QUIZ";
      const gaps = quiz ? missedQuestions(attempt.feedback) : (taskGradeSchema.safeParse(attempt.feedback).data?.improvements ?? []);
      const document = {
        task: quiz ? { type: "QUIZ", title: task.libraryUnit?.title } : personalTaskSchema.safeParse(task.content).data,
        gaps,
        why: item.why,
        goal: item.roadmap.goal,
        taskCount: Math.min(capacity, ADAPT.tasksPerAdaptation),
      };
      const result = await runStructured({
        feature: "roadmap.adapt",
        prompt: roadmapAdaptPrompt,
        input: JSON.stringify(document).replaceAll("<", "\\u003c"),
        schema: adaptationSchema,
        schemaName: "roadmap_adaptation",
        userId,
        maxOutputTokens: 3000,
        timeoutMs: 40_000,
      }).catch((error: unknown) => {
        if (error instanceof AiUnavailableError) return null;
        throw error;
      });
      if (!result) return { created: 0 };
      const reason = result.data.reason.trim();
      const followUps = result.data.tasks.filter((entry) => entry.title.trim() && entry.brief.trim()).slice(0, document.taskCount);
      if (!reason || !followUps.length) throw new AiOutputError("roadmap.adapt", "missing follow-up tasks or their reason");

      return db.$transaction(async (tx) => {
        if (!(await lockActiveItem(tx, item.id, userId))) return { created: 0 };
        if (!(await findFailedAttempt(tx, attemptId, userId))) return { created: 0 };
        const available = await remainingFollowUps(tx, item.id, task.id);
        if (!available) return { created: 0 };
        const last = await tx.task.findFirst({
          where: { roadmapItemId: item.id },
          orderBy: { order: "desc" },
          select: { order: true },
        });
        const { count } = await tx.task.createMany({
          data: followUps.slice(0, available).map((entry, index) => ({
            roadmapItemId: item.id,
            order: (last?.order ?? -1) + 1 + index,
            type: entry.type,
            content: { ...entry, promptVersion: result.promptVersion },
            required: false,
            xp: TASK_XP[entry.type],
            reason,
            adaptedFromId: index === 0 ? attemptId : undefined,
          })),
        });
        return { created: count };
      });
    });
  },
);
