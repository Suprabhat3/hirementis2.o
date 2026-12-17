import "server-only";

import { personalTaskSchema } from "@/lib/ai/schemas/tasks";
import { getDatabase } from "@/lib/db";
import type { GradeFeedback } from "@/modules/learning/types";

import type { ResumeContent } from "./content";
import { profileUpdates } from "./profile-diff";
import { loadProfileFacts } from "./queries";
import type { ProfileUpdateList, ProjectSuggestion, SkillSuggestion } from "./types";

/*
 * "Suggestions from HireMentis" and "Update from profile" data
 * (docs/RESUME_BUILDER_PLAN.md § 4.5 and § 4.6), loaded by the editor page.
 */

/** A skill at this level (0–5) or above, with task or interview evidence, is offered for the resume. */
const SHOWN_LEVEL = 3;

/** A completed roadmap project whose latest review passed, with what the user submitted. */
export async function loadCompletedProject(userId: string, taskId: string) {
  const task = await getDatabase().task.findFirst({
    where: { id: taskId, type: "PROJECT", status: "COMPLETED", roadmapItem: { roadmap: { userId } } },
    select: {
      id: true,
      content: true,
      completedAt: true,
      roadmapItem: { select: { roadmap: { select: { goal: { select: { targetRole: true } } } } } },
      attempts: {
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { passed: true, submission: true, feedback: true },
      },
    },
  });
  const brief = personalTaskSchema.safeParse(task?.content);
  const attempt = task?.attempts[0];
  if (!task || !brief.success || brief.data.type !== "PROJECT" || !attempt?.passed) return null;
  const submission = (attempt.submission ?? {}) as { answer?: unknown; link?: unknown };
  const feedback = attempt.feedback as GradeFeedback | null;
  return {
    taskId: task.id,
    brief: brief.data,
    targetRole: task.roadmapItem.roadmap.goal.targetRole,
    completedAt: task.completedAt,
    answer: typeof submission.answer === "string" ? submission.answer : "",
    link: typeof submission.link === "string" ? submission.link : null,
    strengths: feedback?.kind === "ai" ? feedback.grade.strengths : [],
  };
}

/** Completed roadmap projects and skills the user has shown. Filter them against a resume with filterSuggestions. */
export async function loadSuggestions(userId: string): Promise<{ projects: ProjectSuggestion[]; skills: SkillSuggestion[] }> {
  const db = getDatabase();
  const [tasks, skills] = await Promise.all([
    db.task.findMany({
      where: { type: "PROJECT", status: "COMPLETED", roadmapItem: { roadmap: { userId } } },
      orderBy: { completedAt: "desc" },
      take: 20,
      select: {
        id: true,
        content: true,
        completedAt: true,
        attempts: { where: { userId }, orderBy: { createdAt: "desc" }, take: 1, select: { passed: true, submission: true } },
      },
    }),
    db.userSkill.findMany({
      where: { userId, level: { gte: SHOWN_LEVEL }, evidence: { some: { source: { in: ["TASK", "INTERVIEW"] } } } },
      orderBy: [{ level: "desc" }, { name: "asc" }],
      take: 40,
      select: { name: true, level: true },
    }),
  ]);

  const projects = tasks.flatMap((task): ProjectSuggestion[] => {
    const brief = personalTaskSchema.safeParse(task.content);
    const attempt = task.attempts[0];
    if (!brief.success || brief.data.type !== "PROJECT" || !attempt?.passed) return [];
    const link = (attempt.submission as { link?: unknown } | null)?.link;
    return [{
      taskId: task.id,
      title: brief.data.title,
      link: typeof link === "string" ? link : null,
      completedAt: task.completedAt?.toISOString() ?? null,
    }];
  });

  return { projects, skills: skills.map((skill) => ({ name: skill.name, level: Math.round(skill.level * 10) / 10 })) };
}

/**
 * What "Update from profile" offers for a resume, or null when the profile
 * hasn't changed since the resume last took from it, or nothing differs.
 */
export async function loadProfileUpdateList(
  userId: string,
  resume: { content: ResumeContent; profileSyncedAt: Date },
): Promise<ProfileUpdateList | null> {
  const profile = await getDatabase().profile.findUnique({ where: { userId }, select: { updatedAt: true } });
  if (!profile || profile.updatedAt <= resume.profileSyncedAt) return null;
  const list = profileUpdates(resume.content, await loadProfileFacts(userId));
  return list.updates.length ? list : null;
}
