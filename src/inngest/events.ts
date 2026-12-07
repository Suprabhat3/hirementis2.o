import { eventType } from "inngest";
import { z } from "zod";

/**
 * Every event the app sends. Trigger functions with these and send them with
 * `inngest.send(resumeUploaded.create({ ... }))`, so names and payloads stay typed.
 */

/** A resume file is stored and its ResumeUpload row exists (status PENDING). */
export const resumeUploaded = eventType("resume/uploaded", {
  schema: z.object({
    resumeUploadId: z.string(),
    userId: z.string(),
  }),
});

/**
 * A roadmap row exists in PLANNING with a reserved credit (CreditUse.refId =
 * roadmapId). The job assesses, plans, materialises, then charges or refunds.
 */
export const roadmapRequested = eventType("roadmap/requested", {
  schema: z.object({
    roadmapId: z.string(),
    userId: z.string(),
  }),
});

/**
 * Get a roadmap item ready to open: shared units written for its module, then
 * its shared and personal tasks created. Sent for the first items right after
 * planning (the head start) and when a user opens an item that isn't ready.
 */
export const roadmapItemPrepare = eventType("roadmap-item/prepare", {
  schema: z.object({
    roadmapItemId: z.string(),
    userId: z.string(),
    requestedAt: z.string().optional(),
  }),
});

/** Write a library module's shared units (lessons, quizzes, flashcards). One run per module at a time. */
export const libraryModuleWrite = eventType("library/module.write", {
  schema: z.object({
    moduleId: z.string(),
  }),
});

export const taskGraded = eventType("task/graded", {
  schema: z.object({ attemptId: z.string(), userId: z.string() }),
});

export const interviewPlanRequested = eventType("interview/plan.requested", {
  schema: z.object({ sessionId: z.string(), userId: z.string() }),
});

export const interviewStarted = eventType("interview/started", {
  schema: z.object({ sessionId: z.string(), callId: z.string(), durationMin: z.number().int().positive() }),
});

export const interviewCallEnded = eventType("interview/call.ended", {
  schema: z.object({ sessionId: z.string() }),
});

/** A charged interview has a PENDING FeedbackReport: write it (docs/PHASE_8_PLAN.md § 4). */
export const interviewReportRequested = eventType("interview/report.requested", {
  schema: z.object({ sessionId: z.string() }),
});

/** A pasted job description is saved (status PENDING): read it into JobDescription.parsed (IMPLEMENTATION_PLAN.md § 5.11). */
export const jdSubmitted = eventType("jd/submitted", {
  schema: z.object({ jobDescriptionId: z.string(), userId: z.string() }),
});

/** A user's streak ends tonight unless they finish a task: send the reminder (docs/PHASE_6_PLAN.md § 4.3). */
export const streakAtRisk = eventType("streak/at-risk", {
  schema: z.object({
    userId: z.string(),
    /** The user's local day the reminder is for, "YYYY-MM-DD". */
    day: z.string(),
  }),
});
