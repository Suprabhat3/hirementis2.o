import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { ItemStatus } from "@/generated/prisma/enums";
import type { ItemFocus, RoadmapPlan, RoadmapPlanRecord } from "@/lib/ai/schemas/roadmap";
import { getDatabase } from "@/lib/db";
import { chargeCredit } from "@/modules/credits/service";
import { resolveProposedModule } from "@/modules/library/modules";

import { weeksUntil } from "./context";
import { newModulesInBuildOrder } from "./plan-check";

/*
 * Turning a checked roadmap.plan answer into rows (IMPLEMENTATION_PLAN.md
 * § 5.6 step 4–5): new library modules first, then the roadmap's items, the
 * fit to the user's time, and the credit charge, all in one transaction.
 */

/** Shown when planning finished after its credit had already been given back. */
const CREDIT_SETTLED_REASON = "Planning took too long and was stopped. Please try again.";

/*
 * While a roadmap is PLANNING, Roadmap.plan holds the checked roadmap.plan
 * answer as `{ draft }`. The answer is personal (why each item suits them,
 * what they can skip), so the planning job keeps it here rather than in its
 * step history; saveRoadmap replaces it with the RoadmapPlanRecord. Readers
 * of an active roadmap's plan look for `phases`, which a draft doesn't have.
 */
type PlanDraft = { draft: RoadmapPlan };

export async function saveDraftPlan(roadmapId: string, plan: RoadmapPlan) {
  const value: PlanDraft = { draft: plan };
  await getDatabase().roadmap.updateMany({
    where: { id: roadmapId, status: "PLANNING" },
    data: { plan: value as unknown as Prisma.InputJsonValue },
  });
}

/** The draft saved by saveDraftPlan, or null when there is none. */
export function readDraftPlan(value: unknown): RoadmapPlan | null {
  const draft = (value as Partial<PlanDraft> | null)?.draft;
  return draft && Array.isArray(draft.phases) ? draft : null;
}

export async function loadDraftPlan(roadmapId: string) {
  const { plan } = await getDatabase().roadmap.findUniqueOrThrow({ where: { id: roadmapId }, select: { plan: true } });
  return readDraftPlan(plan);
}

/**
 * Create (or reuse, via the duplicate check) the new modules the plan's items
 * use, parents before children. Returns new-module key → LibraryModule id.
 * Safe to re-run: a module created on an earlier attempt is found again by
 * the duplicate check and reused.
 */
export async function resolveNewModules(plan: RoadmapPlan, context: { roadmapId: string; userId: string }) {
  const ids: Record<string, string> = {};
  for (const proposal of newModulesInBuildOrder(plan)) {
    const parentId = proposal.parentKey ? (ids[proposal.parentKey] ?? null) : proposal.parentId;
    const { moduleId } = await resolveProposedModule(
      {
        title: proposal.title,
        summary: proposal.summary,
        level: proposal.level,
        parentId,
        tags: proposal.tags,
        outline: proposal.outline,
      },
      context,
    );
    ids[proposal.key] = moduleId;
  }
  return ids;
}

type Draft = {
  moduleId: string;
  phase: number;
  why: string;
  focus: Prisma.InputJsonValue | undefined;
  estHours: number | null;
  optional: boolean;
  /** Indexes into the draft list. */
  dependsOn: number[];
  carried: { startedAt: Date | null; completedAt: Date | null } | null;
  fromPlan: boolean;
};

/**
 * Save the roadmap's items and plan (from the draft saveDraftPlan stored),
 * make it ACTIVE and charge the credit. Returns false when there was nothing
 * to do: the roadmap isn't PLANNING any more, so an earlier run already
 * finished, or its credit was refunded and it failed instead. Because
 * everything happens in one transaction behind that check, a re-run never
 * duplicates items or charges twice.
 */
export async function saveRoadmap({
  roadmapId,
  promptVersion,
  newModuleIds,
  creditUseId,
}: {
  roadmapId: string;
  promptVersion: string;
  newModuleIds: Record<string, string>;
  creditUseId: string;
}) {
  return getDatabase().$transaction(
    async (tx) => {
      const roadmap = await tx.roadmap.findUnique({
        where: { id: roadmapId },
        select: {
          status: true,
          plan: true,
          rebuiltFromId: true,
          goal: { select: { hoursPerWeek: true, targetDate: true } },
          _count: { select: { items: true } },
        },
      });
      if (!roadmap || roadmap.status !== "PLANNING") return false;

      // Charged first, inside this transaction: a roadmap only goes ACTIVE with
      // its credit charged. If the reservation was already refunded (the stale
      // job gave up on a run that resumed late), the roadmap fails instead of
      // becoming free.
      if (!(await chargeCredit(creditUseId, tx))) {
        await tx.roadmap.update({
          where: { id: roadmapId },
          data: { status: "FAILED", failureReason: CREDIT_SETTLED_REASON, plan: Prisma.DbNull },
        });
        return false;
      }

      const plan = readDraftPlan(roadmap.plan);
      // The plan step saves it before this step can run; without it, retry and let onFailure fail the roadmap.
      if (!plan) throw new Error(`Roadmap ${roadmapId} has no draft plan to save.`);

      const lastPhase = Math.max(0, plan.phases.length - 1);
      const drafts: Draft[] = [];
      const draftByModule = new Map<string, number>();
      const add = (draft: Draft) => {
        draftByModule.set(draft.moduleId, drafts.length);
        drafts.push(draft);
      };

      // A rebuild keeps what the user finished, even where the new plan leaves it out.
      if (roadmap.rebuiltFromId) {
        // Serialize the carry-over snapshot with task completion.
        await tx.$queryRaw`SELECT id FROM "Roadmap" WHERE id = ${roadmap.rebuiltFromId} FOR NO KEY UPDATE`;
        const done = await tx.roadmapItem.findMany({
          where: { roadmapId: roadmap.rebuiltFromId, status: "COMPLETED" },
          orderBy: { order: "asc" },
        });
        for (const item of done) {
          if (draftByModule.has(item.libraryModuleId)) continue;
          add({
            moduleId: item.libraryModuleId,
            phase: Math.min(item.phase, lastPhase),
            why: item.why,
            focus: item.focus === null ? undefined : (item.focus as Prisma.InputJsonValue),
            estHours: item.estHours,
            optional: item.optional,
            dependsOn: [],
            carried: { startedAt: item.startedAt, completedAt: item.completedAt },
            fromPlan: false,
          });
        }
      }

      // Plan items. A module that's already in (carried over, or two new
      // proposals the duplicate check folded into one) is used once, and
      // dependencies on the dropped copy point at the one kept.
      const draftByRef = new Map<string, number>();
      const pendingDeps: [number, string[]][] = [];
      plan.phases.forEach((phase, phaseIndex) => {
        for (const item of phase.items) {
          const moduleId = newModuleIds[item.moduleRef] ?? item.moduleRef;
          const existing = draftByModule.get(moduleId);
          if (existing !== undefined) {
            draftByRef.set(item.moduleRef, existing);
            continue;
          }
          const focus: ItemFocus = { skip: item.skip, emphasise: item.emphasise };
          draftByRef.set(item.moduleRef, drafts.length);
          pendingDeps.push([drafts.length, item.dependsOn]);
          add({
            moduleId,
            phase: phaseIndex,
            why: item.why,
            focus,
            estHours: item.estHours > 0 ? item.estHours : null,
            optional: item.optional,
            dependsOn: [],
            carried: null,
            fromPlan: true,
          });
        }
      });
      for (const [index, refs] of pendingDeps) {
        // A ref to a module completed in an earlier roadmap has no item here: it's already met.
        const deps = refs
          .map((ref) => draftByRef.get(ref) ?? draftByModule.get(ref))
          .filter((dep): dep is number => dep !== undefined && dep !== index);
        drafts[index].dependsOn = [...new Set(deps)];
      }

      // Order runs across the whole roadmap, phase by phase.
      const sequence = drafts.map((_, index) => index).sort((a, b) => drafts[a].phase - drafts[b].phase || a - b);

      const fit = fitToTime(drafts, sequence, roadmap.goal, plan.fitNote);
      const required = drafts.filter((draft) => !draft.optional);
      const progress = required.length === 0 ? 0 : required.filter((draft) => draft.carried).length / required.length;

      if (roadmap._count.items === 0) {
        const itemIds: string[] = [];
        for (const [order, index] of sequence.entries()) {
          const draft = drafts[index];
          const created = await tx.roadmapItem.create({
            data: {
              roadmapId,
              libraryModuleId: draft.moduleId,
              phase: draft.phase,
              order,
              why: draft.why,
              focus: draft.focus,
              estHours: draft.estHours,
              optional: draft.optional,
              addedBy: "plan",
              status: draft.carried ? "COMPLETED" : "LOCKED",
              startedAt: draft.carried?.startedAt,
              completedAt: draft.carried?.completedAt,
            },
            select: { id: true },
          });
          itemIds[index] = created.id;
        }
        for (const [index, draft] of drafts.entries()) {
          if (draft.carried) continue;
          const waiting = draft.dependsOn.some((dep) => !drafts[dep].carried);
          const status: ItemStatus = waiting ? "LOCKED" : "AVAILABLE";
          await tx.roadmapItem.update({
            where: { id: itemIds[index] },
            data: { dependsOn: draft.dependsOn.map((dep) => itemIds[dep]), status },
          });
        }
      }

      const record: RoadmapPlanRecord = {
        promptVersion,
        phases: plan.phases.map((phase, index) => ({ index, title: phase.title, summary: phase.summary })),
        skipped: plan.skipped,
        fit,
      };
      await tx.roadmap.update({
        where: { id: roadmapId },
        data: {
          title: plan.title,
          summary: plan.summary,
          plan: record,
          status: progress === 1 ? "COMPLETED" : "ACTIVE",
          failureReason: null,
          progress,
          completedAt: progress === 1 ? new Date() : null,
        },
      });

      const used = [...new Set(drafts.filter((draft) => draft.fromPlan).map((draft) => draft.moduleId))];
      await tx.libraryModule.updateMany({ where: { id: { in: used } }, data: { usageCount: { increment: 1 } } });

      // The old roadmap stayed in use while this one was planned; now it retires.
      if (roadmap.rebuiltFromId) {
        await tx.roadmap.updateMany({
          where: { id: roadmap.rebuiltFromId, status: { in: ["ACTIVE", "COMPLETED"] } },
          data: { status: "ARCHIVED" },
        });
      }

      return true;
    },
    // Dozens of small writes; the default 5 s can be tight on a remote database.
    { timeout: 30_000 },
  );
}

/**
 * Fit to time (IMPLEMENTATION_PLAN.md § 5.6 step 5). Compares the required
 * hours still to do with hours per week × weeks to the target date. When it
 * doesn't fit, the latest required items become optional, last first, until
 * it fits or only the first phase is left. Mutates `drafts`.
 */
function fitToTime(
  drafts: Draft[],
  sequence: number[],
  goal: { hoursPerWeek: number | null; targetDate: Date | null },
  note: string,
): RoadmapPlanRecord["fit"] {
  const todo = sequence.map((index) => drafts[index]).filter((draft) => !draft.carried);
  const estimate = () =>
    Math.round(todo.reduce((sum, draft) => sum + (draft.optional ? 0 : (draft.estHours ?? 0)), 0) * 10) / 10;

  const weeks = weeksUntil(goal.targetDate);
  const availableHours = weeks !== null && goal.hoursPerWeek ? Math.round(goal.hoursPerWeek * weeks) : null;
  if (availableHours === null) return { estimatedHours: estimate(), availableHours, fits: null, note };

  let trimmed = 0;
  for (const draft of todo.toReversed()) {
    if (estimate() <= availableHours) break;
    if (draft.optional || draft.phase === 0) continue;
    draft.optional = true;
    trimmed += 1;
  }

  const estimatedHours = estimate();
  const extra = trimmed
    ? ` To fit your time, ${trimmed} later ${trimmed === 1 ? "item is" : "items are"} marked optional.`
    : "";
  return { estimatedHours, availableHours, fits: estimatedHours <= availableHours, note: note + extra };
}
