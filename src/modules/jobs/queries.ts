import "server-only";

import { getDatabase } from "@/lib/db";

import { jobCoverage, mustHaveCount, readParsedJob } from "./read";

/**
 * The active goal's job description, once it has been read: the parsed post,
 * how the user's skills compare with it, and the goal's readiness
 * (IMPLEMENTATION_PLAN.md § 5.11). Null for a role goal or an unread post.
 */
export async function loadActiveJob(userId: string) {
  const db = getDatabase();
  const goal = await db.goal.findFirst({
    where: { userId, isActive: true, type: "JOB_DESCRIPTION" },
    select: {
      id: true,
      targetRole: true,
      readiness: true,
      jobDescription: { select: { id: true, status: true, parsed: true } },
      roadmaps: { where: { status: { in: ["ACTIVE", "COMPLETED"] } }, select: { progress: true }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  const job = goal?.jobDescription?.status === "DONE" ? readParsedJob(goal.jobDescription.parsed) : null;
  if (!goal || !job) return null;

  const [skills, interviews] = await Promise.all([
    db.userSkill.findMany({ where: { userId }, select: { name: true, level: true } }),
    db.interviewSession.count({ where: { userId, jobDescriptionId: goal.jobDescription!.id, report: { status: "DONE" } } }),
  ]);
  const coverage = jobCoverage(job, skills);
  const roadmap = goal.roadmaps[0];
  return {
    goalId: goal.id,
    jobDescriptionId: goal.jobDescription!.id,
    label: goal.targetRole,
    job,
    coverage,
    mustHaves: mustHaveCount(coverage),
    /** Goal.readiness once a roadmap exists (progress refined by interview scores), else null. */
    readiness: roadmap ? goal.readiness : null,
    /** Job-specific practice interviews with a finished report. */
    interviews,
  };
}

export type ActiveJob = NonNullable<Awaited<ReturnType<typeof loadActiveJob>>>;
