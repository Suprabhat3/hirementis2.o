import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { TaskType } from "@/generated/prisma/enums";
import { AiOutputError, runStructured } from "@/lib/ai";
import { taskPersonalPrompt } from "@/lib/ai/prompts/task-personal";
import type { ItemFocus, ModuleOutline, SkillSnapshot } from "@/lib/ai/schemas/roadmap";
import { personalTasksSchema, type PersonalTask, type PersonalTaskContent } from "@/lib/ai/schemas/tasks";
import { getDatabase } from "@/lib/db";
import { DAILY_LIMITS } from "@/modules/credits/plans";

import { preparationWhere, type PreparationRequest } from "./preparation";
import { lockActiveItem } from "./progress";
import { topicMatcher } from "./topic";

/** XP for finishing a task of each type (IMPLEMENTATION_PLAN.md § 5.8). */
export const TASK_XP: Record<TaskType, number> = {
  LESSON: 10,
  FLASHCARDS: 10,
  QUIZ: 20,
  WRITTEN: 25,
  PRACTICE: 25,
  PROJECT: 60,
};

const MAX_PERSONAL_TASKS = 3;

/** Thrown when an item's module still has unwritten units; its tasks would be missing them. */
export class ModuleNotWrittenError extends Error {
  constructor(moduleId: string) {
    super(`Library module ${moduleId} still has unwritten units.`);
    this.name = "ModuleNotWrittenError";
  }
}

/**
 * Create a roadmap item's tasks (IMPLEMENTATION_PLAN.md § 5.7), once:
 * - shared tasks pointing at its module's READY units, leaving out the units
 *   in the item's focus.skip;
 * - 1–3 personal tasks from task.personal, written for this user.
 * Requires the module's units to be written first (writeModuleUnits).
 * Idempotent: an item that already has tasks is left alone. Returns
 * `rateLimited` and creates nothing when the user has reached today's cap
 * on personal tasks (DAILY_LIMITS.personalTasks).
 */
export async function createItemTasks(request: PreparationRequest): Promise<{ created: number; rateLimited?: true }> {
  const db = getDatabase();
  const roadmapItemId = request.roadmapItemId;
  const item = await db.roadmapItem.findFirst({
    where: preparationWhere(request),
    select: {
      why: true,
      focus: true,
      _count: { select: { tasks: true } },
      libraryModule: {
        select: {
          id: true,
          title: true,
          summary: true,
          tags: true,
          outline: true,
          units: { orderBy: { order: "asc" }, select: { id: true, type: true, title: true, status: true } },
        },
      },
      roadmap: { select: { userId: true, assessment: true, goal: { select: { targetRole: true, notes: true } } } },
    },
  });
  if (!item || item._count.tasks > 0) return { created: 0 };

  const libraryModule = item.libraryModule;
  // Creating tasks is once per item, so doing it before the units exist would lose them for good.
  if (libraryModule.units.some((unit) => unit.status === "OUTLINE")) throw new ModuleNotWrittenError(libraryModule.id);

  const focus = (item.focus ?? { skip: [], emphasise: [] }) as Partial<ItemFocus>;
  const skip = new Set((focus.skip ?? []).map((title) => title.trim().toLowerCase()));
  const shared = libraryModule.units.filter((unit) => unit.status === "READY" && !skip.has(unit.title.trim().toLowerCase()));

  const userId = item.roadmap.userId;
  // Tasks are created once per item, so creating them without the personal
  // ones would lose those for good. Over the daily cap nothing is created;
  // the caller says "come back tomorrow" and the next prepare tries again.
  if (!(await underDailyLimit(userId))) return { created: 0, rateLimited: true };
  const personal = await writePersonalTasks({
    userId,
    module: { ...libraryModule, outline: libraryModule.outline as Partial<ModuleOutline> | null },
    why: item.why,
    focus,
    goal: item.roadmap.goal,
    snapshot: item.roadmap.assessment as SkillSnapshot | null,
  });

  const rows: Prisma.TaskCreateManyInput[] = [
    ...shared.map((unit) => ({ type: unit.type, libraryUnitId: unit.id, xp: TASK_XP[unit.type] })),
    ...personal.map((task) => ({ type: task.type, content: task, xp: TASK_XP[task.type] })),
  ].map((row, order) => ({ ...row, roadmapItemId, order }));

  try {
    return await db.$transaction(async (tx) => {
      if (!(await lockActiveItem(tx, roadmapItemId, userId))) return { created: 0 };
      // A retry may supersede the request while the AI is writing personal tasks.
      const current = await tx.roadmapItem.count({ where: { ...preparationWhere(request), tasks: { none: {} } } });
      if (!current) return { created: 0 };
      const { count } = await tx.task.createMany({ data: rows });
      await tx.roadmapItem.update({ where: { id: roadmapItemId }, data: { prepareStatus: "READY" } });
      return { created: count };
    });
  } catch (error) {
    // Two runs raced past the check; the unique (roadmapItemId, order) let only one win.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { created: 0 };
    throw error;
  }
}

/** Personal task writing isn't paid for with credits, so it has a daily cap (§ 5.7). */
async function underDailyLimit(userId: string) {
  const used = await getDatabase().aiUsage.count({
    where: { userId, feature: "task.personal", createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });
  return used < DAILY_LIMITS.personalTasks;
}

type PersonalTaskInput = {
  userId: string;
  module: { title: string; summary: string; tags: string[]; outline: Partial<ModuleOutline> | null };
  why: string;
  focus: Partial<ItemFocus>;
  goal: { targetRole: string; notes: string | null };
  snapshot: SkillSnapshot | null;
};

async function writePersonalTasks(input: PersonalTaskInput): Promise<PersonalTaskContent[]> {
  const profile = await getDatabase().profile.findUnique({
    where: { userId: input.userId },
    select: {
      headline: true,
      skillNames: true,
      projects: { select: { name: true, description: true, techStack: true } },
      experiences: { select: { title: true } },
    },
  });

  const document = {
    module: {
      title: input.module.title,
      summary: input.module.summary,
      topics: input.module.outline?.topics ?? [],
      outcomes: input.module.outline?.outcomes ?? [],
    },
    whyInTheirRoadmap: input.why,
    emphasise: input.focus.emphasise ?? [],
    alreadyKnows: input.focus.skip ?? [],
    goal: { targetRole: input.goal.targetRole, notes: input.goal.notes },
    profile: profile
      ? {
          headline: profile.headline,
          skills: profile.skillNames,
          projects: profile.projects.map((p) => ({
            name: p.name,
            techStack: p.techStack,
            description: p.description?.slice(0, 400) ?? null,
          })),
          experienceTitles: profile.experiences.map((e) => e.title),
        }
      : null,
    skillSnapshot: snapshotForTopic(input.snapshot, input.module),
  };

  const { data, promptVersion } = await runStructured({
    feature: "task.personal",
    prompt: taskPersonalPrompt,
    input: JSON.stringify(document, null, 2),
    schema: personalTasksSchema,
    schemaName: "personal_tasks",
    userId: input.userId,
  });

  const tasks = clampTasks(data.tasks);
  if (!tasks.length) throw new AiOutputError("task.personal", "no personal tasks were generated");
  return tasks.map((task) => ({ ...task, promptVersion }));
}

/** At most three tasks and one PROJECT, whatever the model returned. */
function clampTasks(tasks: PersonalTask[]) {
  let projects = 0;
  return tasks
    .filter((task) => task.type !== "PROJECT" || ++projects === 1)
    .slice(0, MAX_PERSONAL_TASKS);
}

/**
 * The snapshot entries about this module's topic: skills whose words appear in
 * the module's title, summary, topics or tags. The summary is always kept.
 */
function snapshotForTopic(snapshot: SkillSnapshot | null, topic: PersonalTaskInput["module"]) {
  if (!snapshot) return null;
  const relevant = topicMatcher(topic);

  return {
    summary: snapshot.summary,
    strengths: (snapshot.strengths ?? []).filter((s) => relevant(s.skill)),
    gaps: (snapshot.gaps ?? []).filter((g) => relevant(g.skill, g.searchText)),
    skills: (snapshot.skills ?? []).filter((s) => relevant(s.name)),
  };
}
