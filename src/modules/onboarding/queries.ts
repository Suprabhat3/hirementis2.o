import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getDatabase } from "@/lib/db";
import { readSession } from "@/modules/auth/session";
import type { ParsedResume, ResumeParseDraft } from "@/modules/resume/schemas";

import { dateToText } from "./month-year";
import type { ReviewInput } from "./schemas";
import { ONBOARDING_COMPLETE, pathForProgress, requiredProgress, type OnboardingSlug } from "./steps";

/** The signed-in user, or a redirect to sign-in. For pages, actions and route handlers alike. */
export async function requireUserId() {
  const session = await readSession(new Headers(await headers()));
  if (!session?.user.emailVerified) redirect("/sign-in?next=/onboarding");
  return session.user.id;
}

/**
 * Load the user for an onboarding step, sending them to the right step when
 * they skip ahead. Going back to a finished step is allowed.
 */
export async function loadOnboardingStep(slug: OnboardingSlug | "done") {
  const userId = await requireUserId();
  const user = await getDatabase().user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      onboardingStep: true,
      profile: { select: { location: true, currentStatus: true, targetRoleText: true } },
    },
  });
  const needed = slug === "done" ? ONBOARDING_COMPLETE : requiredProgress(slug);
  if (user.onboardingStep < needed) redirect(pathForProgress(user.onboardingStep));
  return user;
}

const EMPTY_REVIEW: ReviewInput = {
  headline: null,
  summary: null,
  yearsExperience: null,
  links: { github: null, linkedin: null, portfolio: null, other: null },
  experiences: [],
  educations: [],
  projects: [],
  certifications: [],
  skills: [],
};

export type ReviewSource = "profile" | "resume" | "empty";

/**
 * What the review step starts from: a resume they just uploaded (`uploadId`),
 * else the saved profile if they've been through review before, else the
 * latest parsed resume, else an empty sheet.
 */
export async function loadReviewStart(
  userId: string,
  finished: number,
  uploadId?: string,
): Promise<{ source: ReviewSource; data: ReviewInput }> {
  const db = getDatabase();

  if (uploadId) {
    // Scoped to the user, so another person's upload id shows nothing.
    const upload = await db.resumeUpload.findFirst({
      where: { id: uploadId, userId, status: "DONE" },
      select: { parsed: true },
    });
    const draft = upload?.parsed as ResumeParseDraft | null | undefined;
    if (draft?.resume) return { source: "resume", data: reviewFromResume(draft.resume) };
  }

  if (finished >= ONBOARDING_COMPLETE) {
    const profile = await db.profile.findUnique({
      where: { userId },
      include: {
        experiences: { orderBy: { startDate: "desc" } },
        educations: { orderBy: { startDate: "desc" } },
        projects: true,
        certifications: { orderBy: { issuedAt: "desc" } },
      },
    });
    if (profile) {
      const links = (profile.links ?? {}) as Partial<Record<keyof ReviewInput["links"], string>>;
      return {
        source: "profile",
        data: {
          headline: profile.headline,
          summary: profile.summary,
          yearsExperience: profile.yearsExperience,
          links: {
            github: links.github ?? null,
            linkedin: links.linkedin ?? null,
            portfolio: links.portfolio ?? null,
            other: links.other ?? null,
          },
          experiences: profile.experiences.map((item) => ({
            title: item.title,
            company: item.company,
            startDate: dateToText(item.startDate),
            endDate: dateToText(item.endDate),
            current: item.current,
            description: item.description,
            highlights: item.highlights,
          })),
          educations: profile.educations.map((item) => ({
            institution: item.institution,
            degree: item.degree,
            field: item.field,
            startDate: dateToText(item.startDate),
            endDate: dateToText(item.endDate),
            grade: item.grade,
          })),
          projects: profile.projects.map((item) => ({
            name: item.name,
            description: item.description,
            techStack: item.techStack,
            url: item.url,
            highlights: item.highlights,
          })),
          certifications: profile.certifications.map((item) => ({
            name: item.name,
            issuer: item.issuer,
            issuedAt: dateToText(item.issuedAt),
            url: item.url,
          })),
          skills: profile.skillNames,
        },
      };
    }
  }

  const upload = await db.resumeUpload.findFirst({
    where: { userId, status: "DONE" },
    orderBy: { createdAt: "desc" },
    select: { parsed: true },
  });
  const draft = upload?.parsed as ResumeParseDraft | null | undefined;
  if (draft?.resume) return { source: "resume", data: reviewFromResume(draft.resume) };

  return { source: "empty", data: EMPTY_REVIEW };
}

function reviewFromResume(resume: ParsedResume): ReviewInput {
  const link = (kind: ParsedResume["basics"]["links"][number]["kind"]) =>
    resume.basics.links.find((item) => item.kind === kind)?.url ?? null;
  return {
    headline: resume.basics.headline,
    summary: resume.basics.summary,
    yearsExperience: resume.basics.yearsExperience,
    links: { github: link("github"), linkedin: link("linkedin"), portfolio: link("portfolio"), other: link("other") },
    experiences: resume.experiences,
    educations: resume.educations,
    projects: resume.projects,
    certifications: resume.certifications.map(({ name, issuer, issuedAt, url }) => ({ name, issuer, issuedAt, url })),
    skills: [...new Set(resume.skills.map((skill) => skill.name.trim()).filter(Boolean))],
  };
}
