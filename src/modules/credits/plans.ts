import type { CreditKind, Plan } from "@/generated/prisma/enums";

/**
 * What each plan gets per rolling window (IMPLEMENTATION_PLAN.md § 5.4).
 * Limits live here, not in the database, so changing them is a deploy, not a
 * migration. Paid plans are added after the MVP.
 */
export type PlanLimits = {
  /** New roadmaps and rebuilds per window. */
  roadmaps: number;
  /** Mock interviews per window. */
  interviews: number;
  /** Length of the rolling window, counted from sign-up. Unused credits don't carry over. */
  periodDays: number;
  /** Longest interview call this plan allows. */
  interviewMaxMinutes: number;
};

export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  FREE: { roadmaps: 1, interviews: 2, periodDays: 30, interviewMaxMinutes: 20 },
};

export function limitFor(plan: Plan, kind: CreditKind) {
  return kind === "ROADMAP" ? PLAN_LIMITS[plan].roadmaps : PLAN_LIMITS[plan].interviews;
}

/** An interview's credit is charged once the call has been connected this long. */
export const INTERVIEW_CHARGE_AFTER_SECONDS = 120;

/** How many shorter calls the user ends themselves are refunded per window. */
export const EARLY_END_REFUNDS_PER_WINDOW = 1;

/**
 * A reservation still unsettled after this long is refunded by the
 * `credits/release-stale` job. Roadmap planning and a capped interview both
 * finish well inside it.
 */
export const STALE_RESERVATION_MINUTES = 120;

/**
 * Daily limits on AI work that credits don't pay for (IMPLEMENTATION_PLAN.md
 * § 5.7). Counted from AiUsage rows for the user over the last 24 hours.
 */
export const DAILY_LIMITS = {
  /** Writing a new set of quick-check questions. */
  quickChecks: 6,
  /** Writing personal tasks for a roadmap item. */
  personalTasks: 12,
  grades: 20,
  adaptations: 6,
  /** "Report a problem" flags on library units. */
  reports: 20,
  /** "Try again" on an interview feedback report that failed (docs/PHASE_8_PLAN.md § 4.3). */
  reportRetries: 3,
  /** Reading a pasted job description. */
  jobParses: 6,
  /** resume.write and resume.improve together, across all resumes (docs/RESUME_BUILDER_PLAN.md § 6). */
  resumeWrites: 40,
  /** resume.tailor. Each one makes a new resume. */
  resumeTailors: 3,
  /** resume.ats: the AI review of the writing in an ATS check. */
  atsChecks: 10,
} as const;
