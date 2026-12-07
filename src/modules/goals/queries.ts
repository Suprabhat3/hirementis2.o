import "server-only";

import { getDatabase } from "@/lib/db";

/**
 * The user's active goal, if they have one, with whether a roadmap has been
 * planned for it (`hasRoadmap`) and whether one is being planned right now
 * (`planning`). One goal is active at a time. A FAILED roadmap was refunded
 * and doesn't count: the goal can still be edited and planned again.
 */
export async function loadActiveGoal(userId: string) {
  const goal = await getDatabase().goal.findFirst({
    where: { userId, isActive: true },
    select: {
      id: true,
      targetRole: true,
      targetDate: true,
      hoursPerWeek: true,
      notes: true,
      type: true,
      jobDescription: { select: { rawText: true, status: true } },
      roadmaps: { where: { status: { not: "FAILED" } }, select: { status: true } },
    },
  });
  if (!goal) return null;
  const { roadmaps, ...rest } = goal;
  return {
    ...rest,
    hasRoadmap: roadmaps.length > 0,
    planning: roadmaps.some((roadmap) => roadmap.status === "PLANNING"),
  };
}

export type ActiveGoal = NonNullable<Awaited<ReturnType<typeof loadActiveGoal>>>;

/** A `@db.Date` value as YYYY-MM-DD. Stored at UTC midnight, so read it in UTC. */
export function dateOnlyText(date: Date | null) {
  return date ? date.toISOString().slice(0, 10) : "";
}
