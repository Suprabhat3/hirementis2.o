import "server-only";

import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { jobSection, readParsedJob } from "@/modules/jobs/read";
import { quickCheckSchema, type ItemFocus, type QuickCheckRecord, type RoadmapPlanRecord } from "@/lib/ai/schemas/roadmap";

/*
 * What roadmap prompts read about the user: the personal profile document,
 * the goal, and the stored quick check. Built here so roadmap.questions and
 * roadmap.assess see the same picture.
 */

const DAY_MS = 86_400_000;

/**
 * Ties stored quick-check questions to the goal text they were written for.
 * Editing the role, the notes or the job description writes new questions;
 * editing hours or date doesn't.
 */
export function goalKey(targetRole: string, notes: string | null, jobDescriptionId: string | null = null) {
  const key = `${targetRole.trim().toLowerCase()}|${notes?.trim() ?? ""}`;
  return jobDescriptionId ? `${key}|jd:${jobDescriptionId}` : key;
}

const quickCheckRecordSchema = z.object({
  promptVersion: z.string(),
  goalKey: z.string(),
  questions: quickCheckSchema.shape.questions,
  answers: z.record(z.string(), z.string()),
  answeredAt: z.string().nullable(),
});

/** Goal.quickCheck, or null when it's empty or not in the expected shape. */
export function readQuickCheck(value: unknown): QuickCheckRecord | null {
  const parsed = quickCheckRecordSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function readPlan(value: unknown): RoadmapPlanRecord | null {
  if (!value || typeof value !== "object" || !Array.isArray((value as RoadmapPlanRecord).phases)) return null;
  return value as RoadmapPlanRecord;
}

export function readFocus(value: unknown): ItemFocus {
  const focus = (value ?? {}) as Partial<ItemFocus>;
  const strings = (list: unknown) => (Array.isArray(list) ? list.filter((s): s is string => typeof s === "string") : []);
  return { skip: strings(focus.skip), emphasise: strings(focus.emphasise) };
}

/** Whole weeks (to one decimal) from now until a `@db.Date`, never below 0. Null without a date. */
export function weeksUntil(date: Date | null, now = new Date()) {
  if (!date) return null;
  return Math.max(0, Math.round(((date.getTime() - now.getTime()) / (7 * DAY_MS)) * 10) / 10);
}

type GoalFields = {
  targetRole: string;
  hoursPerWeek: number | null;
  targetDate: Date | null;
  notes: string | null;
  /** A JD goal's post, read by jd.parse (JobDescription.parsed). */
  jobDescription?: { parsed: unknown } | null;
};

/**
 * The goal as prompt text. Shared by the profile document and the plan input.
 * A JD goal adds the parsed job description, which then is the goal (§ 5.11).
 */
export function goalSection(goal: GoalFields, now = new Date()) {
  const job = readParsedJob(goal.jobDescription?.parsed);
  const goalText = goalFields(goal, now);
  return job ? [goalText, jobSection(job)].join("\n\n") : goalText;
}

function goalFields(goal: GoalFields, now: Date) {
  const weeks = weeksUntil(goal.targetDate, now);
  return section("Goal", [
    `Target role: ${goal.targetRole}`,
    `Hours per week they can give: ${goal.hoursPerWeek ?? "not given"}`,
    goal.targetDate
      ? `Target date: ${dateText(goal.targetDate)} (about ${weeks} weeks from now)`
      : "Target date: none",
    goal.notes ? `Their notes: ${goal.notes}` : null,
  ]);
}

/**
 * The personal profile document for roadmap.questions and roadmap.assess:
 * profile, experience, education, projects, certifications, the goal, and
 * the quick-check answers once there are any.
 */
export async function buildProfileDocument(userId: string, goalId: string) {
  const db = getDatabase();
  const [profile, goal] = await Promise.all([
    db.profile.findUnique({
      where: { userId },
      select: {
        headline: true,
        summary: true,
        currentStatus: true,
        yearsExperience: true,
        skillNames: true,
        experiences: { orderBy: [{ current: "desc" }, { startDate: "desc" }] },
        educations: { orderBy: { startDate: "desc" } },
        projects: true,
        certifications: { orderBy: { issuedAt: "desc" } },
      },
    }),
    db.goal.findFirstOrThrow({
      where: { id: goalId, userId },
      select: {
        targetRole: true, hoursPerWeek: true, targetDate: true, notes: true, quickCheck: true,
        jobDescriptionId: true, jobDescription: { select: { parsed: true } },
      },
    }),
  ]);

  const parts = [
    goalSection(goal),
    section("Profile", [
      profile?.headline ? `Headline: ${profile.headline}` : null,
      profile?.currentStatus ? `Status: ${profile.currentStatus}` : null,
      profile?.yearsExperience != null ? `Years of experience: ${profile.yearsExperience}` : null,
      profile?.summary ? `Summary: ${profile.summary}` : null,
      profile?.skillNames.length ? `Skills, in their own words: ${profile.skillNames.join(", ")}` : null,
    ]),
    section(
      "Experience",
      (profile?.experiences ?? []).map((job) =>
        entry(`${job.title} at ${job.company} (${range(job.startDate, job.endDate, job.current)})`, [
          job.description,
          ...job.highlights,
        ]),
      ),
    ),
    section(
      "Education",
      (profile?.educations ?? []).map((school) =>
        entry(
          [school.degree, school.field].filter(Boolean).join(", ") +
            ` at ${school.institution} (${range(school.startDate, school.endDate, false)})`,
          [school.grade ? `Grade: ${school.grade}` : null],
        ),
      ),
    ),
    section(
      "Projects",
      (profile?.projects ?? []).map((project) =>
        entry(project.techStack.length ? `${project.name} (built with ${project.techStack.join(", ")})` : project.name, [
          project.description,
          ...project.highlights,
        ]),
      ),
    ),
    section(
      "Certifications",
      (profile?.certifications ?? []).map((cert) =>
        [cert.name, cert.issuer && `from ${cert.issuer}`, cert.issuedAt && `(${monthText(cert.issuedAt)})`]
          .filter(Boolean)
          .join(" "),
      ),
    ),
  ];

  const quickCheck = readQuickCheck(goal.quickCheck);
  if (quickCheck && quickCheck.goalKey === goalKey(goal.targetRole, goal.notes, goal.jobDescriptionId)) {
    const answered = quickCheck.questions.flatMap((question) => {
      const choice = question.choices.find((c) => c.id === quickCheck.answers[question.id]);
      return choice ? [`- ${question.prompt}\n  Answer: ${choice.label}`] : [];
    });
    if (answered.length) parts.push(section("Quick-check answers", answered));
  }

  return parts.join("\n\n");
}

function section(title: string, lines: (string | null | undefined)[]) {
  const kept = lines.filter((line): line is string => Boolean(line));
  return `## ${title}\n${kept.length ? kept.join("\n") : "None given."}`;
}

function entry(heading: string, details: (string | null | undefined)[]) {
  const kept = details.filter((line): line is string => Boolean(line?.trim()));
  return [`- ${heading}`, ...kept.map((line) => `  ${line.trim()}`)].join("\n");
}

function range(start: Date | null, end: Date | null, current: boolean) {
  const from = start ? monthText(start) : "?";
  const to = current ? "present" : end ? monthText(end) : "?";
  return `${from} to ${to}`;
}

const monthText = (date: Date) => date.toISOString().slice(0, 7);
const dateText = (date: Date) => date.toISOString().slice(0, 10);
