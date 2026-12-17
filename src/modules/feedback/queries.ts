import "server-only";

import { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "@/lib/db";

import { REPORT } from "./config";
import { deliveryMetricsSchema } from "./delivery";

export const skillScoresSchema = z.array(z.object({ name: z.string(), score: z.number(), evidence: z.string() }));
const improvementsSchema = z.array(z.object({ point: z.string(), how: z.string() }));
const stringsSchema = z.array(z.string());

export type SkillScore = z.infer<typeof skillScoresSchema>[number];

/**
 * Attempts at "the same interview": same type, for technical ones the same
 * topic, and for job-specific ones the same job description. Item interviews
 * store the module title as their focus, so matching on focus also joins
 * attempts across rebuilt roadmaps.
 */
function sameInterview(session: {
  userId: string; type: Prisma.InterviewSessionWhereInput["type"]; focus: string | null; jobDescriptionId: string | null;
}) {
  return {
    userId: session.userId,
    type: session.type,
    ...(session.type === "TECHNICAL" && session.focus ? { focus: { equals: session.focus, mode: "insensitive" as const } } : {}),
    ...(session.type === "COMPANY" ? { jobDescriptionId: session.jobDescriptionId } : {}),
    status: "COMPLETED",
    report: { status: "DONE" },
  } satisfies Prisma.InterviewSessionWhereInput;
}

export async function loadReport(userId: string, sessionId: string) {
  const db = getDatabase();
  const session = await db.interviewSession.findFirst({
    where: { id: sessionId, userId },
    select: {
      id: true, userId: true, type: true, focus: true, createdAt: true, roadmapItemId: true, plan: true, questionIndex: true,
      jobDescriptionId: true,
      report: {
        select: {
          status: true, error: true, overallScore: true, verdict: true, summary: true, strengths: true, improvements: true,
          deliveryMetrics: true, skillScores: true, followUpItemId: true, completedAt: true, attempts: true, retriedAt: true,
          items: {
            orderBy: { id: "asc" },
            select: { id: true, questionId: true, question: true, answerSummary: true, score: true, comment: true, missing: true, idealAnswer: true, startMs: true },
          },
        },
      },
    },
  });
  if (!session?.report) return null;
  const { report } = session;
  if (report.status !== "DONE") {
    return { status: report.status, error: report.error } as const;
  }

  const attemptSelect = { id: true, createdAt: true, report: { select: { overallScore: true, skillScores: true, deliveryMetrics: true } } } as const;
  const [attempts, previous, followUps] = await Promise.all([
    db.interviewSession.findMany({
      where: sameInterview(session),
      orderBy: { createdAt: "desc" },
      take: REPORT.earlierAttempts + 1,
      select: attemptSelect,
    }),
    db.interviewSession.findFirst({
      where: { ...sameInterview(session), createdAt: { lt: session.createdAt } },
      orderBy: { createdAt: "desc" },
      select: attemptSelect,
    }),
    db.task.findMany({
      where: { interviewSessionId: sessionId, roadmapItem: { roadmap: { userId } } },
      orderBy: { order: "asc" },
      select: { id: true, roadmapItemId: true, content: true, status: true, roadmapItem: { select: { libraryModule: { select: { title: true } } } } },
    }),
  ]);
  const askedIds = new Set(report.items.map((item) => item.questionId));
  const plan = z.object({ questions: z.array(z.object({ id: z.string(), prompt: z.string() })) }).safeParse(session.plan).data;
  // Plan order, so the report reads in the order the questions were asked.
  const position = new Map(plan?.questions.map((question, index) => [question.id, index]));
  const items = [...report.items].sort((a, b) =>
    (position.get(a.questionId ?? "") ?? Infinity) - (position.get(b.questionId ?? "") ?? Infinity) || (a.startMs ?? 0) - (b.startMs ?? 0));

  return {
    status: "DONE" as const,
    overallScore: report.overallScore ?? 0,
    verdict: report.verdict,
    summary: report.summary ?? "",
    strengths: stringsSchema.safeParse(report.strengths).data ?? [],
    improvements: improvementsSchema.safeParse(report.improvements).data ?? [],
    delivery: deliveryMetricsSchema.safeParse(report.deliveryMetrics).data ?? null,
    skills: skillScoresSchema.safeParse(report.skillScores).data ?? [],
    items,
    notReached: (plan?.questions ?? []).filter((question) => !askedIds.has(question.id)).map((question) => question.prompt),
    followUps: followUps.map((task) => ({
      id: task.id, itemId: task.roadmapItemId, itemTitle: task.roadmapItem.libraryModule.title, status: task.status,
      title: z.object({ title: z.string() }).safeParse(task.content).data?.title ?? "Follow-up task",
    })),
    previous: previous?.report ? {
      id: previous.id,
      createdAt: previous.createdAt,
      overallScore: previous.report.overallScore ?? 0,
      skills: skillScoresSchema.safeParse(previous.report.skillScores).data ?? [],
      delivery: deliveryMetricsSchema.safeParse(previous.report.deliveryMetrics).data ?? null,
    } : null,
    history: attempts.map((attempt) => ({
      id: attempt.id, createdAt: attempt.createdAt, overallScore: attempt.report?.overallScore ?? 0, current: attempt.id === sessionId,
    })),
  };
}

export type ReportView = NonNullable<Awaited<ReturnType<typeof loadReport>>>;
export type DoneReport = Extract<ReportView, { status: "DONE" }>;

/** The dashboard's Recent feedback card: the latest written report. */
export async function recentFeedback(userId: string) {
  const session = await getDatabase().interviewSession.findFirst({
    where: { userId, status: "COMPLETED", report: { status: "DONE" } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, type: true, focus: true, createdAt: true,
      report: { select: { overallScore: true, verdict: true, improvements: true } },
    },
  });
  if (!session?.report) return null;
  return {
    id: session.id, type: session.type, focus: session.focus, createdAt: session.createdAt,
    overallScore: session.report.overallScore ?? 0,
    verdict: session.report.verdict,
    firstFix: improvementsSchema.safeParse(session.report.improvements).data?.[0] ?? null,
  };
}

/** The interviews page's progress card: every written report's score, oldest first. */
export async function interviewProgress(userId: string) {
  const sessions = await getDatabase().interviewSession.findMany({
    where: { userId, status: "COMPLETED", report: { status: "DONE", overallScore: { not: null } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, type: true, focus: true, createdAt: true, report: { select: { overallScore: true } } },
  });
  return sessions.map(({ report, ...session }) => ({ ...session, score: report?.overallScore ?? 0 }));
}

export type InterviewProgress = Awaited<ReturnType<typeof interviewProgress>>;
