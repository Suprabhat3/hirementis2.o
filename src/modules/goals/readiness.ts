import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { READINESS } from "@/modules/feedback/config";

/**
 * Goal.readiness (docs/PHASE_8_PLAN.md § 1): mostly roadmap progress, refined
 * by the goal's recent interview scores. Before any report it's progress alone.
 */
export async function refreshReadiness(tx: Prisma.TransactionClient, goalId: string): Promise<number> {
  const [roadmap, reports] = await Promise.all([
    tx.roadmap.findFirst({
      where: { goalId, status: { in: ["ACTIVE", "COMPLETED"] } },
      orderBy: { createdAt: "desc" },
      select: { progress: true },
    }),
    tx.feedbackReport.findMany({
      where: { status: "DONE", overallScore: { not: null }, session: { goalId } },
      orderBy: { completedAt: "desc" },
      take: READINESS.recentReports,
      select: { overallScore: true },
    }),
  ]);
  const progress = roadmap?.progress ?? 0;
  const scores = reports.flatMap((report) => report.overallScore ?? []);
  const readiness = scores.length
    ? READINESS.progressWeight * progress
      + (1 - READINESS.progressWeight) * (scores.reduce((sum, score) => sum + score, 0) / scores.length / 10)
    : progress;
  const value = Math.round(Math.min(1, Math.max(0, readiness)) * 1000) / 1000;
  await tx.goal.updateMany({ where: { id: goalId }, data: { readiness: value } });
  return value;
}
