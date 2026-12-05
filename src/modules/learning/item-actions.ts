"use server";

import { revalidatePath } from "next/cache";

import { inngest } from "@/inngest/client";
import { roadmapItemPrepare } from "@/inngest/events";
import { getDatabase } from "@/lib/db";
import { requireUserId } from "@/modules/onboarding/queries";

import { PREPARE_RETRY_MS } from "./config";
import { finishPreparation } from "./preparation";
import { lockActiveItem, unlockDependents } from "./progress";
import type { LearningActionState } from "./types";

export async function startItem(itemId: string): Promise<LearningActionState> {
  return changePreparation(itemId, "start");
}

export async function retryPrepare(itemId: string): Promise<LearningActionState> {
  return changePreparation(itemId, "retry");
}

export async function skipItem(itemId: string): Promise<LearningActionState> {
  const userId = await requireUserId();
  const skipped = await getDatabase().$transaction(async (tx) => {
    if (!(await lockActiveItem(tx, itemId, userId))) return false;
    const [item] = await tx.roadmapItem.updateManyAndReturn({
      where: { id: itemId, optional: true, status: { in: ["AVAILABLE", "IN_PROGRESS"] } },
      data: { status: "SKIPPED" },
      select: { roadmapId: true },
    });
    if (!item) return false;
    await unlockDependents(tx, item.roadmapId);
    return true;
  });
  refreshLearning(itemId);
  return skipped ? { success: "Item skipped." } : { error: "This item can’t be skipped." };
}

async function changePreparation(itemId: string, mode: "start" | "retry"): Promise<LearningActionState> {
  const userId = await requireUserId();
  const result = await getDatabase().$transaction(async (tx) => {
    if (!(await lockActiveItem(tx, itemId, userId))) return { error: "This item is unavailable." };
    const item = await tx.roadmapItem.findUniqueOrThrow({
      where: { id: itemId },
      select: { status: true, prepareStatus: true, prepareRequestedAt: true, _count: { select: { tasks: true } } },
    });
    const now = new Date();
    const freshPreparation = item.prepareStatus === "PREPARING" && item.prepareRequestedAt !== null
      && now.getTime() - item.prepareRequestedAt.getTime() < PREPARE_RETRY_MS;

    if (mode === "start" && item.status !== "AVAILABLE") return { error: "This item can’t be started." };
    if (mode === "retry") {
      const eligibleStatus = item.status === "IN_PROGRESS" || item.status === "AVAILABLE";
      const canRetry = item.prepareStatus === "FAILED" || item.prepareStatus === "RATE_LIMITED"
        || (item.prepareStatus === "PREPARING" && !freshPreparation)
        || (item.prepareStatus === "IDLE" && item.status === "IN_PROGRESS");
      if (!eligibleStatus || !canRetry || item._count.tasks > 0) return { error: "Preparation can’t be retried right now." };
    }

    const needsRequest = !item._count.tasks && !freshPreparation;
    await tx.roadmapItem.update({
      where: { id: itemId },
      data: {
        ...(mode === "start" ? { status: "IN_PROGRESS", startedAt: now } : {}),
        prepareStatus: item._count.tasks ? "READY" : "PREPARING",
        ...(needsRequest ? { prepareRequestedAt: now } : {}),
      },
    });
    return { requestedAt: needsRequest ? now.toISOString() : null };
  });
  if (result.error) return { error: result.error };

  if (result.requestedAt) {
    const request = { roadmapItemId: itemId, userId, requestedAt: result.requestedAt };
    try {
      await inngest.send(roadmapItemPrepare.create(request));
    } catch (error) {
      console.error("[learning] Could not queue item preparation.", error);
      await finishPreparation(request, "FAILED");
      refreshLearning(itemId);
      return { error: "We couldn’t queue preparation. Try again in a moment." };
    }
  }
  refreshLearning(itemId);
  return {};
}

function refreshLearning(itemId: string) {
  revalidatePath("/roadmap");
  revalidatePath(`/roadmap/items/${itemId}`);
}
