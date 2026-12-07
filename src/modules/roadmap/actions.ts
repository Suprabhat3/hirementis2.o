"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { Prisma } from "@/generated/prisma/client";
import { inngest } from "@/inngest/client";
import { roadmapRequested } from "@/inngest/events";
import { roadmapPlanPrompt } from "@/lib/ai/prompts/roadmap-plan";
import { getDatabase } from "@/lib/db";
import { warnOnce } from "@/lib/warn-once";
import { formatResetDate } from "@/modules/credits/format";
import { OutOfCreditsError, refundFailedCredit, reserveCredit } from "@/modules/credits/service";
import { requireUserId } from "@/modules/onboarding/queries";

import { goalKey, readQuickCheck } from "./context";
import type { RoadmapActionResult } from "./types";

/** Thrown inside the transaction when another tab got there first; nothing is written. */
class AlreadyPlanningError extends Error {}

/**
 * The quick check's "Create my roadmap" button. Form fields: `answer:<questionId>`
 * = choiceId for each answered question (all optional). Saves the answers on
 * the goal, then in one transaction creates a PLANNING roadmap and reserves a
 * roadmap credit, sends roadmap/requested and redirects to /roadmap.
 * Out of credits → { ok: false, message, resetsAt }.
 */
export async function createRoadmap(_previous: RoadmapActionResult, formData: FormData): Promise<RoadmapActionResult> {
  const userId = await requireUserId();
  const db = getDatabase();
  const goal = await db.goal.findFirst({
    where: { userId, isActive: true },
    select: {
      id: true, targetRole: true, notes: true, quickCheck: true, jobDescriptionId: true,
      jobDescription: { select: { status: true } },
    },
  });
  if (!goal) redirect("/roadmap/new");
  // A JD goal is planned from the post, so it has to be read first (the quick check page waits for it).
  if (goal.jobDescription && goal.jobDescription.status !== "DONE") redirect("/roadmap/new/check");

  // Only answers to the questions we asked, with choices we offered, are kept.
  const quickCheck = readQuickCheck(goal.quickCheck);
  if (quickCheck && quickCheck.goalKey === goalKey(goal.targetRole, goal.notes, goal.jobDescriptionId)) {
    const answers: Record<string, string> = {};
    for (const question of quickCheck.questions) {
      const choiceId = formData.get(`answer:${question.id}`);
      if (typeof choiceId === "string" && question.choices.some((choice) => choice.id === choiceId)) {
        answers[question.id] = choiceId;
      }
    }
    await db.goal.update({
      where: { id: goal.id },
      data: { quickCheck: { ...quickCheck, answers, answeredAt: new Date().toISOString() } },
    });
  }

  const outcome = await startPlanning(userId, goal.id, goal.targetRole, null);
  if (outcome) return outcome;

  revalidatePath("/dashboard");
  revalidatePath("/roadmap");
  redirect("/roadmap");
}

/**
 * Rebuild the active goal's ACTIVE roadmap for one roadmap credit, from the
 * current profile. The old roadmap stays in use until the new one is ACTIVE,
 * then it's archived and its completed items carry over. Redirects to /roadmap.
 */
export async function rebuildRoadmap(_previous: RoadmapActionResult, formData: FormData): Promise<RoadmapActionResult> {
  void formData;
  const userId = await requireUserId();
  const db = getDatabase();
  const goal = await db.goal.findFirst({ where: { userId, isActive: true }, select: { id: true, targetRole: true } });
  if (!goal) redirect("/roadmap/new");

  const current = await db.roadmap.findFirst({
    where: { userId, goalId: goal.id, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!current) return { ok: false, message: "There’s no roadmap to rebuild yet." };

  const outcome = await startPlanning(userId, goal.id, goal.targetRole, current.id);
  if (outcome) return outcome;

  revalidatePath("/dashboard");
  revalidatePath("/roadmap");
  redirect("/roadmap");
}

/**
 * Create the PLANNING roadmap with its reserved credit in one transaction,
 * then queue planning. Returns a result to show, or null when planning is
 * under way. Redirects to /roadmap when a roadmap is already being planned
 * (or, for a first roadmap, already exists) for this goal.
 */
async function startPlanning(
  userId: string,
  goalId: string,
  targetRole: string,
  rebuiltFromId: string | null,
): Promise<RoadmapActionResult> {
  const db = getDatabase();
  // A first roadmap waits for nothing in flight or in use; a rebuild only for nothing in flight.
  const busy: Prisma.RoadmapWhereInput = {
    userId,
    goalId,
    status: { in: rebuiltFromId ? ["PLANNING"] : ["PLANNING", "ACTIVE"] },
  };

  // Checked again inside the transaction; this early look just skips the credit check.
  if ((await db.roadmap.count({ where: busy })) > 0) redirect("/roadmap");

  let started: { roadmapId: string; creditUseId: string };
  try {
    started = await db.$transaction(async (tx) => {
      // The same lock reserveCredit takes, taken first: a second tab (or a
      // double click) waits here, then sees this request's roadmap in the
      // checks below instead of colliding with it on rebuiltFromId's unique index.
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      if ((await tx.roadmap.count({ where: busy })) > 0) throw new AlreadyPlanningError();
      if (rebuiltFromId) {
        const stillActive = await tx.roadmap.count({ where: { id: rebuiltFromId, userId, status: "ACTIVE" } });
        if (stillActive === 0) throw new AlreadyPlanningError();
        // rebuiltFromId is unique: an earlier failed rebuild of this roadmap gives way to this one.
        await tx.roadmap.updateMany({
          where: { rebuiltFromId, status: "FAILED" },
          data: { rebuiltFromId: null },
        });
      }
      const roadmap = await tx.roadmap.create({
        data: {
          userId,
          goalId,
          title: `Roadmap to ${targetRole}`,
          status: "PLANNING",
          promptVer: roadmapPlanPrompt.version,
          rebuiltFromId,
        },
        select: { id: true },
      });
      const credit = await reserveCredit(tx, { userId, kind: "ROADMAP", refId: roadmap.id });
      return { roadmapId: roadmap.id, creditUseId: credit.id };
    });
  } catch (error) {
    if (error instanceof AlreadyPlanningError) redirect("/roadmap");
    if (error instanceof OutOfCreditsError) {
      const { timezone } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } });
      return {
        ok: false,
        message: `You’ve used your roadmap credit for now. Your next one arrives on ${formatResetDate(error.resetsAt, timezone)}.`,
        resetsAt: error.resetsAt.toISOString(),
      };
    }
    throw error;
  }

  try {
    await inngest.send(roadmapRequested.create({ roadmapId: started.roadmapId, userId }));
  } catch (error) {
    warnOnce(
      "inngest-send",
      "[inngest] Could not queue a background job. Locally, start the Inngest dev server with `pnpm dev:inngest`. In production, set INNGEST_EVENT_KEY.",
    );
    console.error("[roadmap] Could not queue roadmap planning.", error);
    await refundFailedCredit(started.creditUseId);
    await db.roadmap.update({
      where: { id: started.roadmapId },
      data: { status: "FAILED", failureReason: "We couldn’t start planning your roadmap. Please try again." },
    });
    revalidatePath("/dashboard");
    return {
      ok: false,
      message: "We couldn’t start planning your roadmap. Your credit has been refunded. Please try again in a few minutes.",
    };
  }
  return null;
}
