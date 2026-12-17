import "server-only";

import { getDatabase } from "@/lib/db";
import { jobLabel, readParsedJob, UNREAD_JOB_LABEL } from "@/modules/jobs/read";

import type { JobOption } from "./types";

/** How many saved job descriptions the Tailor dialog and the ATS panel offer. */
const MAX_OPTIONS = 10;

/**
 * Job descriptions the user can tailor to or check keywords against
 * (docs/RESUME_BUILDER_PLAN.md § 7 and § 8): the active goal's first, then the
 * others they saved, newest first. Ones that failed to read are left out.
 */
export async function loadJobOptions(userId: string): Promise<JobOption[]> {
  const db = getDatabase();
  const [goal, jobs] = await Promise.all([
    db.goal.findFirst({ where: { userId, isActive: true }, select: { jobDescriptionId: true } }),
    db.jobDescription.findMany({
      where: { userId, status: { not: "FAILED" } },
      orderBy: { createdAt: "desc" },
      take: MAX_OPTIONS + 1,
      select: { id: true, status: true, parsed: true, title: true, company: true },
    }),
  ]);
  const options = jobs.flatMap((job): JobOption[] => {
    const parsed = job.status === "DONE" ? readParsedJob(job.parsed) : null;
    if (job.status === "DONE" && !parsed) return [];
    return [{
      id: job.id,
      label: parsed ? jobLabel(parsed) : UNREAD_JOB_LABEL,
      ready: Boolean(parsed),
      fromGoal: job.id === goal?.jobDescriptionId,
    }];
  });
  return options.sort((a, b) => Number(b.fromGoal) - Number(a.fromGoal)).slice(0, MAX_OPTIONS);
}
