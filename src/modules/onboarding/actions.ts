"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDatabase } from "@/lib/db";

import { textToDate } from "./month-year";
import { findPopularRole } from "./roles";
import { requireUserId } from "./queries";
import { aboutSchema, reviewSchema, toFieldErrors, type FieldErrors } from "./schemas";
import { ONBOARDING_COMPLETE, ONBOARDING_DONE_PATH, ONBOARDING_STEPS } from "./steps";

export type ActionResult = { ok: false; errors: FieldErrors; message?: string } | null;

/**
 * Raise onboardingStep to `finished`, never lower it (going back doesn't undo
 * progress). Returns true when onboarding was already complete, meaning this
 * is an edit from the dashboard rather than a first pass through the wizard.
 */
async function markFinished(userId: string, finished: number) {
  const db = getDatabase();
  const { onboardingStep } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { onboardingStep: true } });
  if (onboardingStep < finished) {
    await db.user.updateMany({ where: { id: userId, onboardingStep: { lt: finished } }, data: { onboardingStep: finished } });
  }
  // The step path in the onboarding layout shows which steps can be opened,
  // and layouts aren't re-rendered on their own, so refresh them with the redirect.
  revalidatePath("/onboarding", "layout");
  revalidatePath("/dashboard");
  return onboardingStep >= ONBOARDING_COMPLETE;
}

/**
 * Step 1: name, location, status and target role. When editing a finished
 * profile, the form offers "Save and continue" (on to the resume step) and
 * "Save and go to dashboard" (`then=dashboard`).
 */
export async function saveAbout(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = aboutSchema.safeParse({
    name: formData.get("name") ?? "",
    location: formData.get("location") ?? "",
    currentStatus: formData.get("currentStatus") ?? undefined,
    targetRole: formData.get("targetRole") ?? "",
  });
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };

  const { name, location, currentStatus, targetRole } = parsed.data;
  // A popular role typed in any case is saved with its usual spelling.
  const role = targetRole ? (findPopularRole(targetRole)?.name ?? targetRole) : targetRole;
  const profile = { location, currentStatus, targetRoleText: role };
  await getDatabase().$transaction([
    getDatabase().user.update({ where: { id: userId }, data: { name } }),
    getDatabase().profile.upsert({ where: { userId }, create: { userId, ...profile }, update: profile }),
  ]);
  const editing = await markFinished(userId, 1);
  redirect(editing && formData.get("then") === "dashboard" ? "/dashboard" : ONBOARDING_STEPS[1].path);
}

/**
 * Step 2 is done: their resume was read, or they chose to fill things in by
 * hand. With an upload id, Review starts from that resume, even when a saved
 * profile exists (someone refreshing their profile from a newer resume).
 */
export async function finishResumeStep(uploadId?: string) {
  const userId = await requireUserId();
  await markFinished(userId, 2);
  const review = ONBOARDING_STEPS[2].path;
  redirect(uploadId ? `${review}?upload=${encodeURIComponent(uploadId)}` : review);
}

/**
 * Step 3: save the reviewed profile. Replaces every experience, education,
 * project and certification with what the form sent, in one transaction.
 */
export async function saveReview(input: unknown): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: toFieldErrors(parsed.error), message: "Some details need fixing. They're marked below." };
  }
  const data = parsed.data;
  const db = getDatabase();

  const fields = {
    headline: data.headline,
    summary: data.summary,
    yearsExperience: data.yearsExperience,
    links: data.links,
    skillNames: [...new Set(data.skills)],
  };

  await db.$transaction(async (tx) => {
    const { id: profileId } = await tx.profile.upsert({
      where: { userId },
      create: { userId, ...fields },
      update: fields,
      select: { id: true },
    });

    // One connection per transaction, so these run in order, not in parallel.
    await tx.experience.deleteMany({ where: { profileId } });
    await tx.education.deleteMany({ where: { profileId } });
    await tx.project.deleteMany({ where: { profileId } });
    await tx.certification.deleteMany({ where: { profileId } });

    await tx.experience.createMany({
      data: data.experiences.map((item) => ({
        profileId,
        title: item.title,
        company: item.company,
        startDate: textToDate(item.startDate),
        endDate: item.current ? null : textToDate(item.endDate),
        current: item.current,
        description: item.description,
        highlights: item.highlights,
      })),
    });
    await tx.education.createMany({
      data: data.educations.map((item) => ({
        profileId,
        institution: item.institution,
        degree: item.degree,
        field: item.field,
        startDate: textToDate(item.startDate),
        endDate: textToDate(item.endDate),
        grade: item.grade,
      })),
    });
    await tx.project.createMany({
      data: data.projects.map((item) => ({
        profileId,
        name: item.name,
        description: item.description,
        techStack: item.techStack,
        url: item.url,
        highlights: item.highlights,
      })),
    });
    await tx.certification.createMany({
      data: data.certifications.map((item) => ({
        profileId,
        name: item.name,
        issuer: item.issuer,
        issuedAt: textToDate(item.issuedAt),
        url: item.url,
      })),
    });
  });

  const editing = await markFinished(userId, 3);
  redirect(editing ? "/dashboard" : ONBOARDING_DONE_PATH);
}
