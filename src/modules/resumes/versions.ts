import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ResumeVersionReason } from "@/generated/prisma/enums";

import { RESUME_LIMITS } from "./config";
import { stableStringify, type ResumeContent, type ResumeDesign, type TemplateKey } from "./content";

/*
 * Resume versions (docs/RESUME_BUILDER_PLAN.md § 2 and § 4.4). Written inside
 * the caller's transaction, after it has locked the resume row, so version
 * numbers never collide.
 */

export type VersionSnapshot = { templateKey: TemplateKey; design: ResumeDesign; content: ResumeContent };

export const VERSION_REASON_LABELS: Record<ResumeVersionReason, string> = {
  CREATED: "Created",
  MANUAL: "Saved version",
  BEFORE_AI: "Before AI changes",
  BEFORE_RESTORE: "Before restoring an older version",
  BEFORE_PROFILE_UPDATE: "Before profile updates",
  EXPORTED: "Downloaded PDF",
};

/** Lock a resume row for the rest of the transaction. Returns false when it isn't the user's. */
export async function lockResume(tx: Prisma.TransactionClient, userId: string, resumeId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Resume" WHERE "id" = ${resumeId} AND "userId" = ${userId} FOR UPDATE`;
  return rows.length > 0;
}

/**
 * Write a version and prune old automatic ones: every MANUAL version stays,
 * plus the latest RESUME_LIMITS.automaticVersions others.
 * With `onlyIfChanged`, nothing is written when the latest version already
 * holds this exact snapshot (used for EXPORTED).
 */
export async function writeVersion(
  tx: Prisma.TransactionClient,
  resumeId: string,
  reason: ResumeVersionReason,
  snapshot: VersionSnapshot,
  options: { label?: string | null; onlyIfChanged?: boolean } = {},
) {
  const latest = await tx.resumeVersion.findFirst({
    where: { resumeId },
    orderBy: { number: "desc" },
    select: { number: true, templateKey: true, design: true, content: true },
  });
  if (options.onlyIfChanged && latest && sameSnapshot(latest, snapshot)) return null;

  const version = await tx.resumeVersion.create({
    data: {
      resumeId,
      number: (latest?.number ?? 0) + 1,
      reason,
      label: reason === "MANUAL" ? options.label?.trim().slice(0, RESUME_LIMITS.versionLabelChars) || null : null,
      templateKey: snapshot.templateKey,
      design: snapshot.design,
      content: snapshot.content,
    },
    select: { id: true, number: true },
  });

  if (reason !== "MANUAL") {
    const stale = await tx.resumeVersion.findMany({
      where: { resumeId, reason: { not: "MANUAL" } },
      orderBy: { number: "desc" },
      skip: RESUME_LIMITS.automaticVersions,
      select: { id: true },
    });
    if (stale.length) await tx.resumeVersion.deleteMany({ where: { id: { in: stale.map((row) => row.id) } } });
  }
  return version;
}

function sameSnapshot(stored: { templateKey: string; design: unknown; content: unknown }, snapshot: VersionSnapshot) {
  return (
    stored.templateKey === snapshot.templateKey &&
    stableStringify(stored.design) === stableStringify(snapshot.design) &&
    stableStringify(stored.content) === stableStringify(snapshot.content)
  );
}
