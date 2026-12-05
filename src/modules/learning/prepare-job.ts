import "server-only";

import { inngest } from "@/inngest/client";
import { roadmapItemPrepare } from "@/inngest/events";
import { AiUnavailableError } from "@/lib/ai";
import { getDatabase } from "@/lib/db";
import { writeLibraryModuleJob } from "@/modules/library/write-job";

import { finishPreparation, preparationWhere, type PreparationRequest } from "./preparation";
import { lockActiveItem } from "./progress";
import { createItemTasks } from "./tasks";

/**
 * `roadmap-item/prepare`: write the module's units if needed, then create the
 * item's tasks (IMPLEMENTATION_PLAN.md § 5.6 head start, § 5.7).
 *
 * The units are written by invoking `library/module.write` rather than here,
 * so its per-module concurrency key keeps two users opening the same module
 * from writing it twice. The request timestamp guards against a stale job
 * overwriting the outcome of a retry.
 */
export const prepareRoadmapItemJob = inngest.createFunction(
  {
    id: "roadmap-item-prepare",
    triggers: [roadmapItemPrepare],
    retries: 3,
    // Personal task generation checks a per-user budget, including across items.
    concurrency: { key: "event.data.userId", limit: 1 },
    onFailure: async ({ event }) => {
      const original = event.data.event;
      const request = readRequest(original);
      if (request) await finishPreparation(request, "FAILED");
    },
  },
  async ({ event, step }) => {
    const request = readRequest(event);
    if (!request) return { skipped: "invalid_request" };

    const item = await step.run("load-preparation-request", async () => {
      if (!event.data.requestedAt) await adoptLegacyRequest(request);
      const found = await getDatabase().roadmapItem.findFirst({
        where: preparationWhere(request),
        select: {
          libraryModuleId: true,
          _count: { select: { tasks: true } },
          libraryModule: { select: { _count: { select: { units: { where: { status: "OUTLINE" } } } } } },
        },
      });
      if (!found) return null;
      return {
        moduleId: found.libraryModuleId,
        hasTasks: found._count.tasks > 0,
        needsUnits: found.libraryModule._count.units > 0,
      };
    });
    if (!item) return { skipped: "inactive_request" };
    if (item.hasTasks) {
      await step.run("ready-existing-tasks", () => finishPreparation(request, "READY"));
      return { skipped: "already_prepared" };
    }

    if (item.needsUnits) {
      const written = await step.invoke("write-module", {
        function: writeLibraryModuleJob,
        data: { moduleId: item.moduleId },
        timeout: "1h",
      });
      if (written.unavailable) {
        await step.run("failed-writing-module", () => finishPreparation(request, "FAILED"));
        return { skipped: "ai_unavailable" };
      }
    }

    const outcome = await step.run("create-tasks", async () => {
      try {
        return await createItemTasks(request);
      } catch (error) {
        if (error instanceof AiUnavailableError) return null;
        throw error;
      }
    });
    if (!outcome) {
      await step.run("failed-writing-tasks", () => finishPreparation(request, "FAILED"));
      return { skipped: "ai_unavailable" };
    }
    if (outcome.rateLimited) {
      await step.run("personal-task-limit", () => finishPreparation(request, "RATE_LIMITED"));
      return { skipped: "rate_limited" };
    }
    if (!outcome.created) await step.run("reconcile-ready", () => finishPreparation(request, "READY"));

    return { created: outcome.created };
  },
);

function readRequest(event: { data?: { roadmapItemId: string; userId: string; requestedAt?: string }; ts?: number }): PreparationRequest | null {
  if (!event.data) return null;
  const requestedAt = new Date(event.data.requestedAt ?? event.ts ?? 0);
  if (!Number.isFinite(requestedAt.getTime())) return null;
  return { ...event.data, requestedAt: requestedAt.toISOString() };
}

// Phase 4 events already in flight had no request timestamp.
async function adoptLegacyRequest(request: PreparationRequest) {
  const requestedAt = new Date(request.requestedAt);
  await getDatabase().$transaction(async (tx) => {
    if (!(await lockActiveItem(tx, request.roadmapItemId, request.userId))) return;
    await tx.roadmapItem.updateMany({
      where: {
        id: request.roadmapItemId,
        status: { in: ["LOCKED", "AVAILABLE", "IN_PROGRESS"] },
        OR: [
          { prepareStatus: "IDLE" },
          {
            prepareStatus: "PREPARING",
            OR: [{ prepareRequestedAt: null }, { prepareRequestedAt: { lte: requestedAt } }],
          },
        ],
      },
      data: { prepareStatus: "PREPARING", prepareRequestedAt: requestedAt },
    });
  });
}
