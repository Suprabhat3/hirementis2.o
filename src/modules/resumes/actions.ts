"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { requireUserId } from "@/modules/onboarding/queries";

import { RESUME_LIMITS, RESUME_MESSAGES } from "./config";
import {
  DEFAULT_DESIGN,
  emptyContent,
  readContent,
  readDesign,
  readTemplateKey,
  resumeContentSchema,
  resumeDesignSchema,
  templateKeySchema,
  withFreshIds,
  type ResumeDesign,
} from "./content";
import { fromProfile } from "./from-profile";
import { createWithLimit } from "./create";
import { latestContact, loadProfileFacts, requireResumeUser } from "./queries";
import { lockResume, writeVersion, type VersionSnapshot } from "./versions";

/*
 * Resume server actions that don't call the AI (docs/RESUME_BUILDER_PLAN.md
 * § 4). Every action checks the resume belongs to the signed-in user, and every
 * write to an existing resume locks its row first.
 */

export type ResumeActionResult = { ok: true } | { ok: false; error: string };

/** The result of a save. `updatedAt` is the new concurrency token. */
export type SaveResult =
  | { ok: true; updatedAt: string }
  | { ok: false; conflict: true; error: string }
  | { ok: false; conflict?: false; error: string };

const snapshotSchema = z.object({
  templateKey: templateKeySchema,
  design: resumeDesignSchema,
  content: resumeContentSchema,
});

const titleSchema = z.string().trim().min(1, "Give the resume a title.").max(RESUME_LIMITS.titleChars, `Keep the title under ${RESUME_LIMITS.titleChars} characters.`);

const createSchema = z.object({
  start: z.enum(["profile", "copy", "blank"]),
  copyOf: z.string().max(64).optional(),
  templateKey: templateKeySchema,
  title: titleSchema,
});

export type CreateResumeState = { error: string | null };

/** "New resume": from the profile, as a copy of another resume, or blank. Opens the editor. */
export async function createResume(_previous: CreateResumeState, form: FormData): Promise<CreateResumeState> {
  const user = await requireResumeUser();
  const parsed = createSchema.safeParse({
    start: form.get("start"),
    copyOf: form.get("copyOf") || undefined,
    templateKey: form.get("templateKey"),
    title: form.get("title"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const { start, copyOf, templateKey, title } = parsed.data;
  const paper = form.get("paper") === "LETTER" ? "LETTER" : "A4";

  const created = await createWithLimit(user.id, async (tx) => {
    if (start === "copy") {
      const source = copyOf ? await tx.resume.findFirst({ where: { id: copyOf, userId: user.id } }) : null;
      const content = source ? readContent(source.content) : null;
      if (!source || !content) return null;
      return {
        title,
        templateKey,
        design: readDesign(source.design),
        content: withFreshIds(content),
        goalId: source.goalId,
        profileSyncedAt: source.profileSyncedAt,
      };
    }
    const goal = await tx.goal.findFirst({ where: { userId: user.id, isActive: true }, select: { id: true } });
    const contact = await latestContact(user.id, tx);
    const design = { ...DEFAULT_DESIGN, paper } satisfies ResumeDesign;
    if (start === "blank") {
      return {
        title,
        templateKey,
        design,
        content: emptyContent({ name: user.name, email: user.email, phone: contact?.phone ?? "", links: contact?.links ?? [] }),
        goalId: goal?.id ?? null,
        profileSyncedAt: new Date(),
      };
    }
    const facts = await loadProfileFacts(user.id, tx);
    return { title, templateKey, design, content: fromProfile(facts, contact), goalId: goal?.id ?? null, profileSyncedAt: new Date() };
  });

  if (created === "limit") return { error: RESUME_MESSAGES.limitReached };
  if (!created) return { error: "That resume isn't available any more. Pick another to copy." };
  revalidatePath("/resumes");
  redirect(`/resumes/${created}`);
}

/** The empty state's one button: a resume from the profile with the Modern template. */
export async function createFirstResume(): Promise<CreateResumeState> {
  const form = new FormData();
  form.set("start", "profile");
  form.set("templateKey", "modern");
  const user = await requireResumeUser();
  const goal = await getDatabase().goal.findFirst({ where: { userId: user.id, isActive: true }, select: { targetRole: true } });
  form.set("title", goal?.targetRole.slice(0, RESUME_LIMITS.titleChars) || "My resume");
  return createResume({ error: null }, form);
}

/** "Duplicate" on a resume card. The copy gets new ids and its own history. */
export async function duplicateResume(resumeId: string): Promise<ResumeActionResult> {
  const userId = await requireUserId();
  const created = await createWithLimit(userId, async (tx) => {
    const source = await tx.resume.findFirst({ where: { id: resumeId, userId } });
    const content = source ? readContent(source.content) : null;
    if (!source || !content) return null;
    return {
      title: `${source.title} (copy)`.slice(0, RESUME_LIMITS.titleChars),
      templateKey: readTemplateKey(source.templateKey),
      design: readDesign(source.design),
      content: withFreshIds(content),
      goalId: source.goalId,
      jobDescriptionId: source.jobDescriptionId,
      profileSyncedAt: source.profileSyncedAt,
    };
  });
  if (created === "limit") return { ok: false, error: RESUME_MESSAGES.limitReached };
  if (!created) return { ok: false, error: RESUME_MESSAGES.notFound };
  revalidatePath("/resumes");
  return { ok: true };
}

export async function deleteResume(resumeId: string): Promise<ResumeActionResult> {
  const userId = await requireUserId();
  const { count } = await getDatabase().resume.deleteMany({ where: { id: resumeId, userId } });
  if (!count) return { ok: false, error: RESUME_MESSAGES.notFound };
  revalidatePath("/resumes");
  return { ok: true };
}

export async function renameResume(resumeId: string, title: string): Promise<ResumeActionResult & { title?: string }> {
  const userId = await requireUserId();
  const parsed = titleSchema.safeParse(title);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the title." };
  const { count } = await getDatabase().resume.updateMany({ where: { id: resumeId, userId }, data: { title: parsed.data } });
  if (!count) return { ok: false, error: RESUME_MESSAGES.notFound };
  revalidatePath("/resumes");
  return { ok: true, title: parsed.data };
}

/**
 * Save the editor's state (autosave, template and design changes, kept AI
 * changes). `baseUpdatedAt` is the updatedAt the editor last saw: if the
 * resume changed since (another tab), nothing is written and the user is
 * asked to reload.
 *
 * `versionBefore` writes a version of the stored state first, so the change
 * can be undone from History: BEFORE_AI when AI changes are kept, and
 * BEFORE_PROFILE_UPDATE (which also moves profileSyncedAt) for profile updates.
 */
export async function saveResume(
  resumeId: string,
  snapshot: VersionSnapshot,
  baseUpdatedAt: string,
  versionBefore?: "BEFORE_AI" | "BEFORE_PROFILE_UPDATE",
): Promise<SaveResult> {
  const userId = await requireUserId();
  const parsed = snapshotSchema.safeParse(snapshot);
  if (!parsed.success) return { ok: false, error: "Some text is too long or a field is missing. Check the highlighted fields." };
  const next = parsed.data;
  try {
    return await getDatabase().$transaction(async (tx) => {
      if (!(await lockResume(tx, userId, resumeId))) return { ok: false, error: RESUME_MESSAGES.notFound };
      const current = await tx.resume.findUniqueOrThrow({
        where: { id: resumeId },
        select: { updatedAt: true, templateKey: true, design: true, content: true },
      });
      if (current.updatedAt.toISOString() !== baseUpdatedAt) {
        return { ok: false, conflict: true, error: RESUME_MESSAGES.conflict };
      }
      if (versionBefore) {
        const stored = storedSnapshot(current);
        if (stored) await writeVersion(tx, resumeId, versionBefore, stored);
      }
      const saved = await tx.resume.update({
        where: { id: resumeId },
        data: {
          templateKey: next.templateKey,
          design: next.design,
          content: next.content,
          ...(versionBefore === "BEFORE_PROFILE_UPDATE" ? { profileSyncedAt: new Date() } : {}),
        },
        select: { updatedAt: true },
      });
      return { ok: true, updatedAt: saved.updatedAt.toISOString() };
    });
  } catch (error) {
    console.error("[resumes] Could not save a resume.", error instanceof Error ? error.name : typeof error);
    return { ok: false, error: RESUME_MESSAGES.saveFailed };
  }
}

function storedSnapshot(row: { templateKey: string; design: unknown; content: unknown }): VersionSnapshot | null {
  const content = readContent(row.content);
  return content ? { templateKey: readTemplateKey(row.templateKey), design: readDesign(row.design), content } : null;
}

/** "Save version" in History, with an optional label. Saves the stored state, so autosave must have caught up. */
export async function saveNamedVersion(resumeId: string, label: string): Promise<ResumeActionResult> {
  const userId = await requireUserId();
  const result = await getDatabase().$transaction(async (tx) => {
    if (!(await lockResume(tx, userId, resumeId))) return false;
    const row = await tx.resume.findUniqueOrThrow({ where: { id: resumeId }, select: { templateKey: true, design: true, content: true } });
    const stored = storedSnapshot(row);
    if (!stored) return false;
    await writeVersion(tx, resumeId, "MANUAL", stored, { label: label.trim() || null });
    return true;
  });
  return result ? { ok: true } : { ok: false, error: RESUME_MESSAGES.notFound };
}

/** One version's snapshot, for previewing it in the editor. */
export async function loadVersion(resumeId: string, versionId: string): Promise<{ ok: true; snapshot: VersionSnapshot } | { ok: false; error: string }> {
  const userId = await requireUserId();
  const version = await getDatabase().resumeVersion.findFirst({
    where: { id: versionId, resumeId, resume: { userId } },
    select: { templateKey: true, design: true, content: true },
  });
  const snapshot = version ? storedSnapshot(version) : null;
  return snapshot ? { ok: true, snapshot } : { ok: false, error: "That version isn't available any more." };
}

/** Versions for the History panel, newest first. */
export async function listResumeVersions(resumeId: string) {
  const userId = await requireUserId();
  const versions = await getDatabase().resumeVersion.findMany({
    where: { resumeId, resume: { userId } },
    orderBy: { number: "desc" },
    select: { id: true, number: true, reason: true, label: true, templateKey: true, createdAt: true },
  });
  return versions.map((version) => ({ ...version, createdAt: version.createdAt.toISOString() }));
}

export type VersionListEntry = Awaited<ReturnType<typeof listResumeVersions>>[number];

/** Restore an older version. The current state is saved first as BEFORE_RESTORE, so a restore can itself be undone. */
export async function restoreVersion(
  resumeId: string,
  versionId: string,
  baseUpdatedAt: string,
): Promise<(SaveResult & { snapshot?: VersionSnapshot })> {
  const userId = await requireUserId();
  return getDatabase().$transaction(async (tx) => {
    if (!(await lockResume(tx, userId, resumeId))) return { ok: false, error: RESUME_MESSAGES.notFound };
    const current = await tx.resume.findUniqueOrThrow({
      where: { id: resumeId },
      select: { updatedAt: true, templateKey: true, design: true, content: true },
    });
    if (current.updatedAt.toISOString() !== baseUpdatedAt) return { ok: false, conflict: true, error: RESUME_MESSAGES.conflict };
    const version = await tx.resumeVersion.findFirst({ where: { id: versionId, resumeId }, select: { templateKey: true, design: true, content: true } });
    const target = version ? storedSnapshot(version) : null;
    if (!target) return { ok: false, error: "That version isn't available any more." };
    const stored = storedSnapshot(current);
    if (stored) await writeVersion(tx, resumeId, "BEFORE_RESTORE", stored);
    const saved = await tx.resume.update({
      where: { id: resumeId },
      data: { templateKey: target.templateKey, design: target.design, content: target.content },
      select: { updatedAt: true },
    });
    return { ok: true, updatedAt: saved.updatedAt.toISOString(), snapshot: target };
  });
}

/**
 * "Not now" on the profile notice: hide it until the profile changes again.
 * Any write moves updatedAt, so this checks the editor's token like a save
 * and returns the new one. The same applies to every action that writes a
 * resume the editor has open.
 */
export async function dismissProfileUpdate(resumeId: string, baseUpdatedAt: string): Promise<SaveResult> {
  const userId = await requireUserId();
  return getDatabase().$transaction(async (tx) => {
    if (!(await lockResume(tx, userId, resumeId))) return { ok: false, error: RESUME_MESSAGES.notFound };
    const current = await tx.resume.findUniqueOrThrow({ where: { id: resumeId }, select: { updatedAt: true } });
    if (current.updatedAt.toISOString() !== baseUpdatedAt) return { ok: false, conflict: true, error: RESUME_MESSAGES.conflict };
    const saved = await tx.resume.update({ where: { id: resumeId }, data: { profileSyncedAt: new Date() }, select: { updatedAt: true } });
    return { ok: true, updatedAt: saved.updatedAt.toISOString() };
  });
}
