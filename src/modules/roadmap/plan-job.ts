import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { inngest } from "@/inngest/client";
import { roadmapItemPrepare, roadmapRequested } from "@/inngest/events";
import { AiOutputError, AiUnavailableError, runStructured } from "@/lib/ai";
import { roadmapAssessPrompt } from "@/lib/ai/prompts/roadmap-assess";
import { roadmapPlanPrompt } from "@/lib/ai/prompts/roadmap-plan";
import { roadmapPlanSchema, skillSnapshotSchema, type RoadmapPlan, type SkillSnapshot } from "@/lib/ai/schemas/roadmap";
import { getDatabase } from "@/lib/db";
import { refundFailedCredit } from "@/modules/credits/service";
import { findCandidates, type LibraryCandidate } from "@/modules/library/search";

import { buildProfileDocument, goalSection } from "./context";
import { loadDraftPlan, resolveNewModules, saveDraftPlan, saveRoadmap } from "./materialise";
import { checkPlan } from "./plan-check";

/*
 * `roadmap/requested` → assess → find candidates → plan → materialise →
 * charge, then a head start on the first items (IMPLEMENTATION_PLAN.md § 5.6, § 9).
 *
 * Expected failures (AI off, unusable output, a plan that fails its checks
 * twice) mark the roadmap FAILED and refund the credit at once. Anything else
 * is retried, then onFailure does the same with a general reason.
 */

/** Reasons the roadmap page shows with status FAILED. It says the credit came back. */
const FAILURE = {
  unavailable: "Roadmap planning isn't available right now. Please try again later.",
  unusable: "We couldn't put together a roadmap that passed our checks. Please try again.",
  unknown: "Something went wrong while planning your roadmap. Please try again.",
} as const;

type FailureKind = keyof typeof FAILURE;

/** A plan that still failed its checks after one retry. */
class PlanCheckError extends Error {
  constructor(problems: string[]) {
    super(`roadmap.plan failed its checks twice: ${problems.join(" ")}`);
    this.name = "PlanCheckError";
  }
}

/** Most new modules a plan's gaps are searched for, so the candidate list stays readable. */
const MAX_GAP_QUERIES = 8;
/** Items whose content is written right after planning. */
const HEAD_START_ITEMS = 3;

export const planRoadmapJob = inngest.createFunction(
  {
    id: "roadmap-plan",
    triggers: [roadmapRequested],
    retries: 2,
    // One run per roadmap at a time, even if the event is sent twice.
    concurrency: { key: "event.data.roadmapId", limit: 1 },
    onFailure: async ({ event }) => {
      await failPlanning(event.data.event.data.roadmapId, "unknown");
    },
  },
  async ({ event, step }) => {
    const { roadmapId, userId } = event.data;

    const start = await step.run("load", async () => {
      const roadmap = await getDatabase().roadmap.findFirst({
        where: { id: roadmapId, userId, status: "PLANNING" },
        select: { goalId: true },
      });
      if (!roadmap) return null;
      const credit = await getDatabase().creditUse.findUnique({
        where: { kind_refId: { kind: "ROADMAP", refId: roadmapId } },
        select: { id: true },
      });
      return { goalId: roadmap.goalId, creditUseId: credit?.id ?? null };
    });
    if (!start) return { skipped: true };

    const { goalId, creditUseId } = start;
    if (!creditUseId) {
      // createRoadmap always reserves in the same transaction; a roadmap without one wasn't paid for.
      await step.run("fail-no-credit", () => failPlanning(roadmapId, "unknown"));
      return { ok: false };
    }

    // One step that calls the AI and saves, returning only neutral search
    // text, so the profile and snapshot never sit in Inngest's step history.
    const assessed = await step.run("assess", () =>
      expected(async () => {
        const db = getDatabase();
        const stored = await db.roadmap.findUniqueOrThrow({ where: { id: roadmapId }, select: { assessment: true } });
        // Already saved by an earlier attempt: don't pay for it, or add evidence, twice.
        const snapshot =
          (stored.assessment as SkillSnapshot | null) ?? (await assessAndSave({ roadmapId, userId, goalId }));
        return snapshot.gaps.map((gap) => gap.searchText.trim()).filter(Boolean).slice(0, MAX_GAP_QUERIES);
      }),
    );
    if (!assessed.ok) return fail(assessed.reason);

    const candidates = await step.run("candidates", () =>
      expected(() => (assessed.value.length ? findCandidates(assessed.value, { userId }) : Promise.resolve([]))),
    );
    if (!candidates.ok) return fail(candidates.reason);

    // Like assess: the checked plan is personal, so it's saved on the roadmap
    // as a draft and nothing but "done" goes into the step history.
    const planned = await step.run("plan", () =>
      expected(async () => {
        if (await loadDraftPlan(roadmapId)) return true;
        await saveDraftPlan(roadmapId, await planWithChecks({ roadmapId, userId, goalId, candidates: candidates.value }));
        return true;
      }),
    );
    if (!planned.ok) return fail(planned.reason);

    const resolved = await step.run("new-modules", () =>
      expected(async () => {
        const { _count } = await getDatabase().roadmap.findUniqueOrThrow({
          where: { id: roadmapId },
          select: { _count: { select: { items: true } } },
        });
        // Items already exist, so their modules were resolved by an earlier run.
        if (_count.items > 0) return {};
        const plan = await loadDraftPlan(roadmapId);
        // Gone only if the roadmap stopped PLANNING (failed or saved) meanwhile; save then does nothing.
        if (!plan) return {};
        return resolveNewModules(plan, { roadmapId, userId });
      }),
    );
    if (!resolved.ok) return fail(resolved.reason);

    await step.run("save", () =>
      saveRoadmap({
        roadmapId,
        promptVersion: roadmapPlanPrompt.version,
        newModuleIds: resolved.value,
        creditUseId,
      }),
    );

    const headStart = await step.run("pick-head-start", async () => {
      return getDatabase().$transaction(async (tx) => {
        const [active] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "Roadmap" WHERE id = ${roadmapId} AND "userId" = ${userId} AND status = 'ACTIVE' FOR NO KEY UPDATE
        `;
        if (!active) return [];
        const items = await tx.roadmapItem.findMany({
          where: { roadmapId, status: { not: "COMPLETED" } },
          orderBy: { order: "asc" },
          take: HEAD_START_ITEMS,
          select: { id: true },
        });
        const requestedAt = new Date();
        const queued = await tx.roadmapItem.updateManyAndReturn({
          where: {
            id: { in: items.map((item) => item.id) },
            prepareStatus: "IDLE",
            status: { not: "SKIPPED" },
            tasks: { none: {} },
          },
          data: { prepareStatus: "PREPARING", prepareRequestedAt: requestedAt },
          select: { id: true },
        });
        return queued.map((item) => ({ roadmapItemId: item.id, userId, requestedAt: requestedAt.toISOString() }));
      });
    });
    if (headStart.length) {
      await step.sendEvent(
        "head-start",
        headStart.map((item) => roadmapItemPrepare.create(typeof item === "string" ? { roadmapItemId: item, userId } : item)),
      );
    }

    return { ok: true };

    async function fail(reason: FailureKind) {
      await step.run("save-failure", () => failPlanning(roadmapId, reason));
      return { ok: false };
    }
  },
);

/** Run the assessment and save it: Roadmap.assessment, UserSkill levels and their evidence. */
async function assessAndSave({ roadmapId, userId, goalId }: { roadmapId: string; userId: string; goalId: string }) {
  const { data: snapshot } = await runStructured({
    feature: "roadmap.assess",
    prompt: roadmapAssessPrompt,
    input: await buildProfileDocument(userId, goalId),
    schema: skillSnapshotSchema,
    schemaName: "skill_snapshot",
    userId,
  });

  const skills = new Map<string, SkillSnapshot["skills"][number]>();
  for (const skill of snapshot.skills) {
    const key = skill.name.trim().toLowerCase();
    if (key && !skills.has(key)) skills.set(key, skill);
  }

  await getDatabase().$transaction(
    async (tx) => {
      await tx.roadmap.update({ where: { id: roadmapId }, data: { assessment: snapshot } });
      for (const [key, skill] of skills) {
        const level = clamp(skill.level, 0, 5);
        const confidence = clamp(skill.confidence, 0, 1);
        const before = await tx.userSkill.findUnique({
          where: { userId_key: { userId, key } },
          select: { level: true },
        });
        const saved = await tx.userSkill.upsert({
          where: { userId_key: { userId, key } },
          create: { userId, key, name: skill.name.trim(), level, confidence },
          update: { name: skill.name.trim(), level, confidence },
          select: { id: true },
        });
        await tx.skillEvidence.create({
          data: { userSkillId: saved.id, source: "ROADMAP", refId: roadmapId, delta: level - (before?.level ?? 0) },
        });
      }
    },
    { timeout: 30_000 },
  );

  return snapshot;
}

/**
 * Ask roadmap.plan, check the answer, and ask once more with the problems
 * listed if it fails. Returns the plan; throws PlanCheckError after two misses.
 */
async function planWithChecks({
  roadmapId,
  userId,
  goalId,
  candidates,
}: {
  roadmapId: string;
  userId: string;
  goalId: string;
  candidates: LibraryCandidate[];
}): Promise<RoadmapPlan> {
  const db = getDatabase();
  const [roadmap, goal, done] = await Promise.all([
    db.roadmap.findUniqueOrThrow({ where: { id: roadmapId }, select: { assessment: true } }),
    db.goal.findFirstOrThrow({
      where: { id: goalId, userId },
      select: { targetRole: true, hoursPerWeek: true, targetDate: true, notes: true, jobDescription: { select: { parsed: true } } },
    }),
    // Finished in earlier roadmaps (a rebuild's old one included): don't plan them again.
    db.roadmapItem.findMany({
      where: { status: "COMPLETED", roadmap: { userId, id: { not: roadmapId } } },
      distinct: ["libraryModuleId"],
      select: { libraryModule: { select: { id: true, title: true } } },
    }),
  ]);

  const doneModules = done.map((item) => item.libraryModule);
  const input = [
    goalSection(goal),
    `## Skill snapshot\n${JSON.stringify(roadmap.assessment, null, 2)}`,
    `## Candidate modules\n${
      candidates.length
        ? JSON.stringify(
            candidates.map((candidate) => ({
              id: candidate.id,
              path: candidate.path,
              title: candidate.title,
              summary: candidate.summary,
              level: candidate.level,
              children: candidate.children,
              units: candidate.units.map((unit) => unit.title),
            })),
            null,
            2,
          )
        : "None yet: the library has nothing close. Propose new modules."
    }`,
    `## Modules they already completed\n${
      doneModules.length ? JSON.stringify(doneModules, null, 2) : "None."
    }`,
  ].join("\n\n");

  // Children are listed with ids too, so they're valid refs and parents as well.
  const childIds = candidates.flatMap((candidate) => candidate.children.map((child) => child.id));
  const candidateIds = new Set([...candidates.map((candidate) => candidate.id), ...childIds]);
  // Items must be leaf modules: tasks come from an item's own units, so a
  // parent's children would never be studied (§ 5.5, units sit on leaves).
  const parents = await db.libraryModule.findMany({
    where: { parentId: { in: [...candidateIds] }, status: { not: "RETIRED" } },
    distinct: ["parentId"],
    select: { parentId: true },
  });
  const parentIds = new Set(parents.flatMap((row) => (row.parentId ? [row.parentId] : [])));
  const doneIds = new Set(doneModules.map((module) => module.id));

  const ask = (text: string) =>
    runStructured({
      feature: "roadmap.plan",
      prompt: roadmapPlanPrompt,
      input: text,
      schema: roadmapPlanSchema,
      schemaName: "roadmap_plan",
      userId,
    });

  const first = await ask(input);
  const problems = checkPlan(first.data, { candidateIds, parentIds, doneModuleIds: doneIds });
  if (problems.length === 0) return first.data;

  const retry = await ask(
    `${input}\n\n## Problems with your previous answer\nFix these and answer again in full:\n${problems
      .map((problem) => `- ${problem}`)
      .join("\n")}`,
  );
  const remaining = checkPlan(retry.data, { candidateIds, parentIds, doneModuleIds: doneIds });
  if (remaining.length) throw new PlanCheckError(remaining);
  return retry.data;
}

/** Run a step's work, turning expected failures into a value instead of a retry. */
async function expected<T>(
  work: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; reason: FailureKind }> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof AiUnavailableError) return { ok: false, reason: "unavailable" };
    if (error instanceof AiOutputError || error instanceof PlanCheckError) {
      console.error("[roadmap] Planning gave an unusable result.", error);
      return { ok: false, reason: "unusable" };
    }
    throw error;
  }
}

/**
 * Mark a roadmap that's still PLANNING as FAILED and refund its credit.
 * Does nothing to a roadmap that already finished, so a late onFailure
 * (e.g. the head start failing) can't undo a good roadmap.
 */
async function failPlanning(roadmapId: string, kind: FailureKind) {
  await getDatabase().$transaction(async (tx) => {
    const { count } = await tx.roadmap.updateMany({
      where: { id: roadmapId, status: "PLANNING" },
      // The draft plan is personal and no longer needed.
      data: { status: "FAILED", failureReason: FAILURE[kind], plan: Prisma.DbNull },
    });
    if (count === 0) return;
    const credit = await tx.creditUse.findUnique({
      where: { kind_refId: { kind: "ROADMAP", refId: roadmapId } },
      select: { id: true },
    });
    if (credit) await refundFailedCredit(credit.id, tx);
  });
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
