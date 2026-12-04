import "server-only";

import { inngest } from "@/inngest/client";
import { libraryModuleWrite } from "@/inngest/events";
import { AiUnavailableError } from "@/lib/ai";

import { listOutlineUnitIds, markModuleReadyIfWritten, writeUnit } from "./content";

/**
 * `library/module.write`: write a module's shared units, one run per module at
 * a time (IMPLEMENTATION_PLAN.md § 5.5). Each unit is its own step, so a retry
 * picks up at the unit that failed instead of rewriting finished ones.
 *
 * Without an AI key nothing can be written, so the run ends with
 * `unavailable: true` instead of burning retries; the module stays OUTLINE
 * and the next request tries again.
 */
export const writeLibraryModuleJob = inngest.createFunction(
  {
    id: "library-module-write",
    triggers: [libraryModuleWrite],
    retries: 3,
    concurrency: { key: "event.data.moduleId", limit: 1 },
  },
  async ({ event, step }) => {
    const { moduleId } = event.data;

    const unitIds = await step.run("list-units", () => listOutlineUnitIds(moduleId));

    let written = 0;
    for (const unitId of unitIds) {
      const outcome = await step.run(`write-unit-${unitId}`, async () => {
        try {
          return (await writeUnit(unitId)) ? "written" : "skipped";
        } catch (error) {
          if (error instanceof AiUnavailableError) return "unavailable";
          throw error;
        }
      });
      if (outcome === "unavailable") return { written, ready: false, unavailable: true };
      if (outcome === "written") written += 1;
    }

    const ready = await step.run("mark-module-ready", () => markModuleReadyIfWritten(moduleId));
    return { written, ready, unavailable: false };
  },
);
