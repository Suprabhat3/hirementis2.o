"use server";

import { z } from "zod";

import { ReportReason } from "@/generated/prisma/enums";
import { getDatabase } from "@/lib/db";
import { DAILY_LIMITS } from "@/modules/credits/plans";
import { requireUserId } from "@/modules/onboarding/queries";

import { DAY_MS } from "./config";
import { lockActiveItem } from "./progress";
import type { LearningActionState } from "./types";

const reportInput = z.object({ reason: z.enum(ReportReason), note: z.string().trim().max(1000) });

export async function reportProblem(taskId: string, _previous: LearningActionState, form: FormData): Promise<LearningActionState> {
  const userId = await requireUserId();
  const input = reportInput.safeParse({ reason: form.get("reason"), note: form.get("note") ?? "" });
  if (!input.success) return { error: "Choose a reason and keep your note to 1,000 characters or less." };

  return getDatabase().$transaction(async (tx) => {
    // Separate from other limits and from the roadmap lock, since reports span roadmaps.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`learning-reports:${userId}`}, 0))`;
    const task = await tx.task.findFirst({
      where: { id: taskId, roadmapItem: { roadmap: { userId, status: "ACTIVE" } } },
      select: { roadmapItemId: true, libraryUnitId: true },
    });
    if (!task?.libraryUnitId || !(await lockActiveItem(tx, task.roadmapItemId, userId))) {
      return { error: "A report can only be sent from one of your shared learning tasks." };
    }
    const item = await tx.roadmapItem.findUniqueOrThrow({
      where: { id: task.roadmapItemId },
      select: { status: true },
    });
    if (item.status === "LOCKED" || item.status === "AVAILABLE") {
      return { error: "Start this item before reporting its content." };
    }

    const now = new Date();
    const cutoff = new Date(now.getTime() - DAY_MS);
    const [{ used }] = await tx.$queryRaw<{ used: bigint }[]>`
      SELECT count(*) AS used
      FROM "ContentReport" AS report
      CROSS JOIN LATERAL unnest(report."submittedAt") AS submission("timestamp")
      WHERE report."userId" = ${userId} AND submission."timestamp" >= ${cutoff}
    `;
    if (used >= BigInt(DAILY_LIMITS.reports)) return { error: "You’ve reached today’s report limit. Try again tomorrow." };

    const libraryUnitId = task.libraryUnitId;
    const where = { userId_libraryUnitId: { userId, libraryUnitId } };
    const report = await tx.contentReport.findUnique({ where, select: { submittedAt: true } });
    const submittedAt = [...(report?.submittedAt.filter((date) => date >= cutoff) ?? []), now];
    const data = { taskId, ...input.data, note: input.data.note || null, submittedAt };
    await tx.contentReport.upsert({
      where,
      create: { ...data, userId, libraryUnitId },
      update: { ...data, resolvedAt: null },
    });
    return { success: "Thanks, we’ll check it." };
  });
}
