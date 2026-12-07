"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { inngest } from "@/inngest/client";
import { jdSubmitted } from "@/inngest/events";
import { getDatabase } from "@/lib/db";
import { warnOnce } from "@/lib/warn-once";
import { DAILY_LIMITS } from "@/modules/credits/plans";
import type { GoalActionResult } from "@/modules/goals/actions";
import { requireUserId } from "@/modules/onboarding/queries";
import { toFieldErrors } from "@/modules/onboarding/schemas";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

import { JOB_QUEUE_FAILED } from "./config";
import { UNREAD_JOB_LABEL } from "./read";
import { jobGoalSchema } from "./schemas";

const DAY_MS = 86_400_000;

/**
 * Save a goal from a pasted job description (IMPLEMENTATION_PLAN.md § 5.11).
 * Like saveGoal: the active goal is updated in place while it has no roadmap,
 * otherwise a new goal becomes active, and nothing changes while a roadmap is
 * being planned. A new post is read by `jd/submitted`; the quick check waits
 * for it. Saving the same post again only updates the time fields.
 * Saving uses no credit; planning the roadmap does.
 */
export async function saveJobGoal(_previous: GoalActionResult, formData: FormData): Promise<GoalActionResult> {
  const userId = await requireUserId();
  const parsed = jobGoalSchema.safeParse({
    rawText: formData.get("rawText") ?? "",
    hoursPerWeek: formData.get("hoursPerWeek") ?? undefined,
    targetDate: formData.get("targetDate") ?? "",
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };

  const db = getDatabase();
  const { onboardingStep } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { onboardingStep: true } });
  if (onboardingStep < ONBOARDING_COMPLETE) redirect("/onboarding");

  const { rawText, hoursPerWeek, targetDate, notes } = parsed.data;
  const fields = { hoursPerWeek, targetDate: targetDate ? new Date(`${targetDate}T00:00:00Z`) : null, notes };

  const outcome = await db.$transaction(async (tx) => {
    // The same lock saveGoal and startPlanning take.
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const active = await tx.goal.findFirst({
      where: { userId, isActive: true },
      select: {
        id: true,
        jobDescription: { select: { id: true, rawText: true, status: true } },
        roadmaps: { where: { status: { not: "FAILED" } }, select: { status: true } },
      },
    });
    if (active?.roadmaps.some((roadmap) => roadmap.status === "PLANNING")) return { kind: "planning" } as const;
    const editable = active && active.roadmaps.length === 0 ? active : null;

    // The same post on the goal being edited: keep its reading, change only the time fields.
    const same = editable?.jobDescription;
    if (same && same.rawText === rawText && same.status !== "FAILED") {
      await tx.goal.update({ where: { id: editable.id }, data: fields });
      return { kind: "kept" } as const;
    }

    const read = await tx.jobDescription.count({ where: { userId, createdAt: { gte: new Date(Date.now() - DAY_MS) } } });
    if (read >= DAILY_LIMITS.jobParses) return { kind: "limited" } as const;

    const job = await tx.jobDescription.create({ data: { userId, rawText }, select: { id: true } });
    const goal = { type: "JOB_DESCRIPTION" as const, targetRole: UNREAD_JOB_LABEL, jobDescriptionId: job.id, ...fields };
    if (editable) {
      await tx.goal.update({ where: { id: editable.id }, data: goal });
    } else {
      // One active goal per user (partial unique index), so retire the old one first.
      if (active) await tx.goal.update({ where: { id: active.id }, data: { isActive: false } });
      await tx.goal.create({ data: { userId, ...goal } });
    }
    return { kind: "queued", jobDescriptionId: job.id } as const;
  });

  if (outcome.kind === "planning") {
    return {
      ok: false,
      errors: {},
      message: "Your roadmap is still being planned. You can change your goal once it’s ready, usually in a minute or two.",
    };
  }
  if (outcome.kind === "limited") {
    return {
      ok: false,
      errors: {},
      message: `You’ve added ${DAILY_LIMITS.jobParses} job descriptions today. Please try again tomorrow.`,
    };
  }
  if (outcome.kind === "queued") {
    try {
      await inngest.send(jdSubmitted.create({ jobDescriptionId: outcome.jobDescriptionId, userId }));
    } catch (error) {
      warnOnce(
        "inngest-send",
        "[inngest] Could not queue a background job. Locally, start the Inngest dev server with `pnpm dev:inngest`. In production, set INNGEST_EVENT_KEY.",
      );
      console.error("[jobs] Could not queue reading a job description.", error);
      await db.jobDescription.update({
        where: { id: outcome.jobDescriptionId },
        data: { status: "FAILED", error: JOB_QUEUE_FAILED },
      });
    }
  }

  revalidatePath("/dashboard");
  // The quick check waits for the post to be read, then asks its questions.
  redirect("/roadmap/new/check");
}
