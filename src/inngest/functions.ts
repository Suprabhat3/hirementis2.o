import "server-only";

import { releaseStaleCreditsJob } from "@/modules/credits/release-stale-job";
import { streakAtRiskEmailJob, streakEvaluateJob } from "@/modules/gamification/streak-job";
import { reportInterviewJob } from "@/modules/feedback/report-job";
import { finishInterviewJob, reconcileInterviewJob, recoverInterviewJobs } from "@/modules/interviews/finish-job";
import { planInterviewJob } from "@/modules/interviews/plan-job";
import { parseJobJob } from "@/modules/jobs/parse-job";
import { adaptTaskJob } from "@/modules/learning/adapt-job";
import { prepareRoadmapItemJob } from "@/modules/learning/prepare-job";
import { writeLibraryModuleJob } from "@/modules/library/write-job";
import { parseResumeJob } from "@/modules/resume/parse-job";
import { planRoadmapJob } from "@/modules/roadmap/plan-job";

/** Every background function. Add new ones here so /api/inngest serves them. */
export const functions = [
  parseResumeJob, releaseStaleCreditsJob, planRoadmapJob, prepareRoadmapItemJob, writeLibraryModuleJob, adaptTaskJob,
  streakEvaluateJob, streakAtRiskEmailJob,
  planInterviewJob, finishInterviewJob, reconcileInterviewJob, recoverInterviewJobs,
  reportInterviewJob,
  parseJobJob,
];
