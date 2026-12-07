import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { PersonalTask } from "@/lib/ai/schemas/tasks";
import { lockActiveItem } from "@/modules/learning/progress";
import { TASK_XP } from "@/modules/learning/tasks";

import { REPORT } from "./config";
import { nextSkillLevel, skillKey } from "./scoring";

/**
 * What a finished report changes outside itself (docs/PHASE_8_PLAN.md § 4.2
 * step 4). Every function is idempotent per session, so a retried job can't
 * apply the same interview twice.
 */

export async function applySkillScores(
  tx: Prisma.TransactionClient,
  userId: string,
  sessionId: string,
  skills: { name: string; score: number }[],
) {
  const already = await tx.skillEvidence.findFirst({
    where: { source: "INTERVIEW", refId: sessionId, userSkill: { userId } },
    select: { id: true },
  });
  if (already) return 0;

  const unique = new Map<string, { name: string; score: number }>();
  for (const skill of skills) {
    const name = skill.name.trim().slice(0, 80);
    const key = skillKey(name);
    if (key && !unique.has(key)) unique.set(key, { name, score: skill.score });
  }
  for (const [key, skill] of unique) {
    const before = await tx.userSkill.findUnique({
      where: { userId_key: { userId, key } },
      select: { level: true, confidence: true },
    });
    const next = nextSkillLevel(before, skill.score);
    const saved = await tx.userSkill.upsert({
      where: { userId_key: { userId, key } },
      create: { userId, key, name: skill.name, ...next },
      update: next,
      select: { id: true },
    });
    await tx.skillEvidence.create({
      data: {
        userSkillId: saved.id, source: "INTERVIEW", refId: sessionId,
        delta: Math.round((next.level - (before?.level ?? 0)) * 100) / 100,
        note: `Mock interview: ${skill.score.toFixed(1)}/10`,
      },
    });
  }
  return unique.size;
}

/**
 * Where follow-ups go: the interview's own roadmap item (even when completed;
 * it isn't reopened), else the current item, else the latest completed one.
 * Only items on the active roadmap, since only those can be worked on.
 */
async function followUpItemId(tx: Prisma.TransactionClient, userId: string, roadmapItemId: string | null) {
  const activeRoadmap = { userId, status: "ACTIVE", goal: { isActive: true } } satisfies Prisma.RoadmapWhereInput;
  if (roadmapItemId) {
    const own = await tx.roadmapItem.findFirst({
      where: { id: roadmapItemId, status: { in: ["IN_PROGRESS", "COMPLETED"] }, roadmap: activeRoadmap },
      select: { id: true },
    });
    if (own) return own.id;
  }
  const current = await tx.roadmapItem.findFirst({
    where: { status: "IN_PROGRESS", roadmap: activeRoadmap },
    orderBy: [{ phase: "asc" }, { order: "asc" }],
    select: { id: true },
  });
  if (current) return current.id;
  const recent = await tx.roadmapItem.findFirst({
    where: { status: "COMPLETED", roadmap: activeRoadmap },
    orderBy: [{ completedAt: "desc" }, { order: "desc" }],
    select: { id: true },
  });
  return recent?.id ?? null;
}

export async function addFollowUpTasks(
  tx: Prisma.TransactionClient,
  input: { userId: string; sessionId: string; roadmapItemId: string | null; label: string; promptVersion: string; tasks: PersonalTask[] },
): Promise<string | null> {
  const tasks = input.tasks.filter((task) => task.title.trim() && task.brief.trim()).slice(0, REPORT.maxFollowUps);
  if (!tasks.length) return null;
  const existing = await tx.task.findFirst({ where: { interviewSessionId: input.sessionId }, select: { roadmapItemId: true } });
  if (existing) return existing.roadmapItemId;

  const itemId = await followUpItemId(tx, input.userId, input.roadmapItemId);
  if (!itemId || !(await lockActiveItem(tx, itemId, input.userId))) return null;
  const last = await tx.task.findFirst({ where: { roadmapItemId: itemId }, orderBy: { order: "desc" }, select: { order: true } });
  await tx.task.createMany({
    data: tasks.map((task, index) => ({
      roadmapItemId: itemId,
      order: (last?.order ?? -1) + 1 + index,
      type: task.type,
      content: { ...task, promptVersion: input.promptVersion },
      required: false,
      xp: TASK_XP[task.type],
      reason: `Added after your mock interview on ${input.label}, to practise what it showed.`,
      interviewSessionId: input.sessionId,
    })),
  });
  return itemId;
}

/** Labels each transcript turn with the plan question it belongs to, from where each question was asked. */
export async function linkTurnsToQuestions(
  tx: Prisma.TransactionClient,
  sessionId: string,
  starts: { questionId: string; turnIndex: number }[],
) {
  const ordered = [...starts].sort((a, b) => a.turnIndex - b.turnIndex);
  await tx.interviewTurn.updateMany({ where: { sessionId }, data: { questionId: null } });
  for (const [position, start] of ordered.entries()) {
    const end = ordered[position + 1]?.turnIndex;
    await tx.interviewTurn.updateMany({
      where: { sessionId, index: end === undefined ? { gte: start.turnIndex } : { gte: start.turnIndex, lt: end } },
      data: { questionId: start.questionId },
    });
  }
}
