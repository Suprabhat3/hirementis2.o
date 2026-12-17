import "server-only";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "@/lib/db";
import { DAILY_LIMITS } from "@/modules/credits/plans";
import { readSession } from "@/modules/auth/session";
import { dateToText } from "@/modules/onboarding/month-year";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

import { readContent, readDesign, readTemplateKey, type ResumeBasics } from "./content";
import { readProfileLinks, type ProfileFacts } from "./from-profile";

const DAY_MS = 86_400_000;

/** The signed-in user for resume pages: sign-in first, then onboarding. */
export async function requireResumeUser(path = "/resumes") {
  const session = await readSession(new Headers(await headers()));
  if (!session?.user.emailVerified) redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  if (session.user.onboardingStep < ONBOARDING_COMPLETE) redirect("/onboarding");
  return session.user;
}

const listSelect = {
  id: true,
  title: true,
  templateKey: true,
  design: true,
  content: true,
  atsScore: true,
  ats: true,
  updatedAt: true,
  createdAt: true,
  jobDescription: { select: { title: true, company: true, parsed: true } },
} satisfies Prisma.ResumeSelect;

/** The user's resumes, most recently edited first. Unreadable content is skipped, not shown broken. */
export async function listResumes(userId: string) {
  const rows = await getDatabase().resume.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: listSelect,
  });
  return rows.flatMap((row) => {
    const content = readContent(row.content);
    if (!content) return [];
    return [{
      ...row,
      content,
      design: readDesign(row.design),
      templateKey: readTemplateKey(row.templateKey),
    }];
  });
}

export type ResumeListEntry = Awaited<ReturnType<typeof listResumes>>[number];

/** One resume for the editor, scoped to the user. Calls notFound() otherwise. */
export async function loadResume(userId: string, resumeId: string) {
  const row = await getDatabase().resume.findFirst({
    where: { id: resumeId, userId },
    select: {
      id: true,
      title: true,
      templateKey: true,
      design: true,
      content: true,
      goalId: true,
      jobDescriptionId: true,
      tailoredFromId: true,
      profileSyncedAt: true,
      ats: true,
      atsScore: true,
      updatedAt: true,
      createdAt: true,
      goal: { select: { targetRole: true, jobDescriptionId: true } },
      jobDescription: { select: { id: true, title: true, company: true, parsed: true, status: true } },
    },
  });
  const content = row ? readContent(row.content) : null;
  if (!row || !content) notFound();
  return { ...row, content, design: readDesign(row.design), templateKey: readTemplateKey(row.templateKey) };
}

export type LoadedResume = Awaited<ReturnType<typeof loadResume>>;

/** The profile in the shape fromProfile() and the AI prompts read. */
export async function loadProfileFacts(userId: string, db: Prisma.TransactionClient = getDatabase()): Promise<ProfileFacts> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      profile: {
        select: {
          headline: true,
          summary: true,
          location: true,
          links: true,
          skillNames: true,
          experiences: { orderBy: [{ current: "desc" }, { startDate: "desc" }] },
          educations: { orderBy: { startDate: "desc" } },
          projects: true,
          certifications: { orderBy: { issuedAt: "desc" } },
        },
      },
    },
  });
  const profile = user.profile;
  return {
    name: user.name,
    email: user.email,
    headline: profile?.headline ?? null,
    summary: profile?.summary ?? null,
    location: profile?.location ?? null,
    links: readProfileLinks(profile?.links),
    skillNames: profile?.skillNames ?? [],
    experiences: (profile?.experiences ?? []).map((entry) => ({
      company: entry.company,
      title: entry.title,
      start: dateToText(entry.startDate),
      end: dateToText(entry.endDate),
      current: entry.current,
      description: entry.description,
      highlights: entry.highlights,
    })),
    educations: (profile?.educations ?? []).map((entry) => ({
      institution: entry.institution,
      degree: entry.degree,
      field: entry.field,
      start: dateToText(entry.startDate),
      end: dateToText(entry.endDate),
      grade: entry.grade,
    })),
    projects: (profile?.projects ?? []).map((entry) => ({
      name: entry.name,
      description: entry.description,
      techStack: entry.techStack,
      url: entry.url,
      highlights: entry.highlights,
    })),
    certifications: (profile?.certifications ?? []).map((entry) => ({
      name: entry.name,
      issuer: entry.issuer,
      date: dateToText(entry.issuedAt),
      url: entry.url,
    })),
  };
}

/** The phone and links from the user's most recently edited resume, for a new one (the profile has no phone). */
export async function latestContact(userId: string, db: Prisma.TransactionClient = getDatabase()): Promise<Pick<ResumeBasics, "phone" | "links"> | null> {
  const latest = await db.resume.findFirst({ where: { userId }, orderBy: { updatedAt: "desc" }, select: { content: true } });
  const content = latest ? readContent(latest.content) : null;
  return content ? { phone: content.basics.phone, links: content.basics.links } : null;
}

/** When the profile last changed, for the "Update from profile" notice. */
export async function profileChangedAt(userId: string) {
  const profile = await getDatabase().profile.findUnique({ where: { userId }, select: { updatedAt: true } });
  return profile?.updatedAt ?? null;
}

export type ResumeAiKind = "resumeWrites" | "resumeTailors" | "atsChecks";

/** The AiUsage features each daily limit counts. Rejected answers are tagged `.rejected` and don't count. */
export const LIMIT_FEATURES: Record<ResumeAiKind, string[]> = {
  resumeWrites: ["resume.write", "resume.improve"],
  resumeTailors: ["resume.tailor"],
  atsChecks: ["resume.ats"],
};

/** How many of each daily AI limit the user has used in the last 24 hours. */
export async function resumeAiUsage(userId: string, db: Prisma.TransactionClient = getDatabase()) {
  const since = new Date(Date.now() - DAY_MS);
  const rows = await db.aiUsage.groupBy({
    by: ["feature"],
    where: { userId, createdAt: { gte: since }, feature: { in: Object.values(LIMIT_FEATURES).flat() } },
    _count: { _all: true },
  });
  const count = (kind: ResumeAiKind) =>
    rows.filter((row) => LIMIT_FEATURES[kind].includes(row.feature)).reduce((total, row) => total + row._count._all, 0);
  return {
    resumeWrites: { used: count("resumeWrites"), limit: DAILY_LIMITS.resumeWrites },
    resumeTailors: { used: count("resumeTailors"), limit: DAILY_LIMITS.resumeTailors },
    atsChecks: { used: count("atsChecks"), limit: DAILY_LIMITS.atsChecks },
  };
}

export type ResumeAiUsage = Awaited<ReturnType<typeof resumeAiUsage>>;

/** A resume's versions, newest first, without their content. */
export async function listVersions(userId: string, resumeId: string) {
  return getDatabase().resumeVersion.findMany({
    where: { resumeId, resume: { userId } },
    orderBy: { number: "desc" },
    select: { id: true, number: true, reason: true, label: true, templateKey: true, createdAt: true },
  });
}

export function assertFound<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) notFound();
  return value;
}
