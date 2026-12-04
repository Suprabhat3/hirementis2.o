import "server-only";

import { inngest } from "@/inngest/client";
import { roadmapItemPrepare } from "@/inngest/events";
import { AiUnavailableError } from "@/lib/ai";
import { getDatabase } from "@/lib/db";
import { writeLibraryModuleJob } from "@/modules/library/write-job";

import { createItemTasks } from "./tasks";

/**
 * `roadmap-item/prepare`: write the module's units if needed, then create the
 * item's tasks (IMPLEMENTATION_PLAN.md § 5.6 head start, § 5.7).
 *
 * The units are written by invoking `library/module.write` rather than here,
 * so its per-module concurrency key keeps two users opening the same module
 * from writing it twice. Without an AI key the run ends quietly; the next
 * prepare event tries again. Anything else is retried.
 */
export const prepareRoadmapItemJob = inngest.createFunction(
  {
    id: "roadmap-item-prepare",
    triggers: [roadmapItemPrepare],
    retries: 3,
    concurrency: { key: "event.data.roadmapItemId", limit: 1 },
  },
  async ({ event, step }) => {
    const { roadmapItemId, userId } = event.data;

    const item = await step.run("load-item", async () => {
      const found = await getDatabase().roadmapItem.findFirst({
        where: { id: roadmapItemId, roadmap: { userId } },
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
    // Not this user's item (or gone), or already prepared.
    if (!item) return { skipped: "not_found" };
    if (item.hasTasks) return { skipped: "already_prepared" };

    if (item.needsUnits) {
      const written = await step.invoke("write-module", {
        function: writeLibraryModuleJob,
        data: { moduleId: item.moduleId },
        timeout: "1h",
      });
      if (written.unavailable) return { skipped: "ai_unavailable" };
    }

    const outcome = await step.run("create-tasks", async () => {
      try {
        return await createItemTasks(roadmapItemId);
      } catch (error) {
        if (error instanceof AiUnavailableError) return null;
        throw error;
      }
    });
    if (!outcome) return { skipped: "ai_unavailable" };
    // Today's personal-task cap is reached; opening the item later prepares it.
    if (outcome.rateLimited) return { skipped: "rate_limited" };

    return { created: outcome.created };
  },
);
