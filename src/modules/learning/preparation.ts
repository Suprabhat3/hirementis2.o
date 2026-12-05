import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { PrepareStatus } from "@/generated/prisma/enums";
import { getDatabase } from "@/lib/db";

import { lockActiveItem } from "./progress";

export type PreparationRequest = { roadmapItemId: string; userId: string; requestedAt: string };

export function preparationWhere(request: PreparationRequest): Prisma.RoadmapItemWhereInput {
  return {
    id: request.roadmapItemId,
    roadmap: { userId: request.userId, status: "ACTIVE" },
    status: { in: ["LOCKED", "AVAILABLE", "IN_PROGRESS"] },
    prepareStatus: "PREPARING",
    prepareRequestedAt: new Date(request.requestedAt),
  };
}

export async function finishPreparation(request: PreparationRequest, prepareStatus: Exclude<PrepareStatus, "IDLE" | "PREPARING">) {
  await getDatabase().$transaction(async (tx) => {
    if (!(await lockActiveItem(tx, request.roadmapItemId, request.userId))) return;
    await tx.roadmapItem.updateMany({
      where: {
        ...preparationWhere(request),
        tasks: prepareStatus === "READY" ? { some: {} } : { none: {} },
      },
      data: { prepareStatus },
    });
  });
}
