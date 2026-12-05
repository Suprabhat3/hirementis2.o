import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ItemStatus } from "@/generated/prisma/enums";
import type { ModuleOutline } from "@/lib/ai/schemas/roadmap";

import { topicMatcher } from "./topic";

export async function lockActiveItem(tx: Prisma.TransactionClient, itemId: string, userId: string): Promise<boolean> {
  // Lock the parent first so sibling completions see each other's final state.
  const [roadmap] = await tx.$queryRaw<{ id: string }[]>`
    SELECT roadmap.id
    FROM "Roadmap" AS roadmap
    JOIN "RoadmapItem" AS item ON item."roadmapId" = roadmap.id
    WHERE item.id = ${itemId} AND roadmap."userId" = ${userId} AND roadmap.status = 'ACTIVE'
    FOR NO KEY UPDATE OF roadmap
  `;
  if (!roadmap) return false;
  const [item] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "RoadmapItem"
    WHERE id = ${itemId} AND "roadmapId" = ${roadmap.id}
    FOR UPDATE
  `;
  return !!item;
}

export async function completeTask(tx: Prisma.TransactionClient, taskId: string, itemId: string): Promise<void> {
  await tx.task.updateMany({
    where: { id: taskId, roadmapItemId: itemId, status: { in: ["TODO", "IN_PROGRESS"] } },
    data: { status: "COMPLETED", completedAt: new Date() },
  });
  await completeItemIfDone(tx, itemId);
}

export async function completeItemIfDone(tx: Prisma.TransactionClient, itemId: string): Promise<void> {
  const item = await tx.roadmapItem.findFirst({
    where: {
      id: itemId,
      status: "IN_PROGRESS",
      tasks: { some: { required: true }, none: { required: true, status: { not: "COMPLETED" } } },
    },
    select: { roadmapId: true },
  });
  if (!item) return;

  await tx.roadmapItem.update({ where: { id: itemId }, data: { status: "COMPLETED", completedAt: new Date() } });
  await recordSkillEvidence(tx, itemId);
  await unlockDependents(tx, item.roadmapId);
}

export async function unlockDependents(tx: Prisma.TransactionClient, roadmapId: string): Promise<void> {
  const items = await tx.roadmapItem.findMany({
    where: { roadmapId },
    select: { id: true, status: true, dependsOn: true, optional: true },
  });
  const resolved = new Set(items.filter((item) => isResolved(item.status)).map((item) => item.id));
  const unlocked = items.filter((item) => item.status === "LOCKED" && dependenciesResolved(item.dependsOn, resolved));
  if (unlocked.length) {
    await tx.roadmapItem.updateMany({
      where: { id: { in: unlocked.map((item) => item.id) }, status: "LOCKED" },
      data: { status: "AVAILABLE" },
    });
  }

  const required = items.filter((item) => !item.optional);
  const done = required.filter((item) => resolved.has(item.id)).length;
  const complete = done === required.length;
  await tx.roadmap.updateMany({
    where: { id: roadmapId, status: "ACTIVE" },
    data: {
      progress: complete ? 1 : done / required.length,
      ...(complete ? { status: "COMPLETED", completedAt: new Date() } : {}),
    },
  });
}

function isResolved(status: ItemStatus) {
  return status === "COMPLETED" || status === "SKIPPED";
}

function dependenciesResolved(dependsOn: string[], resolved: ReadonlySet<string>) {
  return dependsOn.every((id) => resolved.has(id));
}

function skillDelta(average: number | null) {
  return average !== null && average >= 0.8 ? 0.5 : 0.25;
}

async function recordSkillEvidence(tx: Prisma.TransactionClient, itemId: string) {
  const item = await tx.roadmapItem.findUniqueOrThrow({
    where: { id: itemId },
    select: {
      roadmap: { select: { userId: true } },
      libraryModule: { select: { title: true, tags: true, outline: true } },
    },
  });
  const userId = item.roadmap.userId;
  const previous = await tx.skillEvidence.findFirst({
    where: { refId: itemId, source: "TASK", userSkill: { userId } },
    select: { id: true },
  });
  if (previous) return;

  const topic = item.libraryModule;
  const matchesTopic = topicMatcher({ ...topic, outline: topic.outline as Partial<ModuleOutline> | null });
  const skills = await tx.userSkill.findMany({
    where: { userId },
    orderBy: { key: "asc" },
    select: { id: true, name: true },
  });
  const matched = skills.filter((skill) => matchesTopic(skill.name));
  if (!matched.length) {
    const name = topic.title.trim();
    const key = name.toLowerCase();
    matched.push(await tx.userSkill.upsert({
      where: { userId_key: { userId, key } },
      create: { userId, key, name, level: 0, confidence: 0 },
      update: { key },
      select: { id: true, name: true },
    }));
  }
  // Each graded task's best score, so earlier failed tries don't drag the boost down.
  const best = await tx.taskAttempt.groupBy({
    by: ["taskId"],
    where: { userId, score: { not: null }, task: { roadmapItemId: itemId } },
    _max: { score: true },
  });
  const scores = best.flatMap((row) => row._max.score ?? []);
  const delta = skillDelta(scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null);
  for (const skill of matched) {
    await tx.$executeRaw`
      UPDATE "UserSkill"
      SET level = LEAST(5.0, level + ${delta}),
          confidence = LEAST(1.0, confidence + 0.1),
          "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = ${skill.id}
    `;
    await tx.skillEvidence.create({
      data: { userSkillId: skill.id, source: "TASK", refId: itemId, delta, note: `Completed ${topic.title}` },
    });
  }
}
