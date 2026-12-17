import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "@/lib/db";

import { RESUME_LIMITS } from "./config";
import type { ResumeContent, ResumeDesign, TemplateKey } from "./content";
import { writeVersion } from "./versions";

/*
 * Creating a resume under the per-user limit. Kept out of actions.ts: an
 * export of a "use server" file is callable from the browser, and this one
 * takes a userId.
 */

export type NewResume = {
  title: string;
  templateKey: TemplateKey;
  design: ResumeDesign;
  content: ResumeContent;
  goalId: string | null;
  jobDescriptionId?: string | null;
  tailoredFromId?: string | null;
  profileSyncedAt: Date;
};

/**
 * Create a resume inside a transaction that holds the user's row lock, so two
 * tabs can't both pass the resume limit. Returns the new id, "limit", or null
 * when `build` returns null. Also used by tailoring.
 */
export async function createWithLimit(
  userId: string,
  build: (tx: Prisma.TransactionClient) => Promise<NewResume | null>,
): Promise<string | "limit" | null> {
  return getDatabase().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const count = await tx.resume.count({ where: { userId } });
    if (count >= RESUME_LIMITS.resumes) return "limit" as const;
    const data = await build(tx);
    if (!data) return null;
    const resume = await tx.resume.create({
      data: {
        userId,
        title: data.title,
        templateKey: data.templateKey,
        design: data.design,
        content: data.content,
        goalId: data.goalId,
        jobDescriptionId: data.jobDescriptionId ?? null,
        tailoredFromId: data.tailoredFromId ?? null,
        profileSyncedAt: data.profileSyncedAt,
      },
      select: { id: true },
    });
    await writeVersion(tx, resume.id, "CREATED", { templateKey: data.templateKey, design: data.design, content: data.content });
    return resume.id;
  });
}

