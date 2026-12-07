import "server-only";

import { ReportReadyEmail } from "@/emails/report-ready";
import { getServerEnv } from "@/env";
import type { Prisma } from "@/generated/prisma/client";
import { inngest } from "@/inngest/client";
import { interviewReportRequested } from "@/inngest/events";
import { AiOutputError, AiUnavailableError, runStructured } from "@/lib/ai";
import { interviewFeedbackPrompt } from "@/lib/ai/prompts/interview-feedback";
import { answerNoteSchema, interviewPlanSchema } from "@/lib/ai/schemas/interview";
import { feedbackReportSchema, type FeedbackReportOutput } from "@/lib/ai/schemas/feedback";
import { getDatabase } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { refundFailedCredit } from "@/modules/credits/service";
import { refreshReadiness } from "@/modules/goals/readiness";
import { interviewCredit } from "@/modules/interviews/queries";
import { interviewTypeLabel } from "@/modules/interviews/config";

import { addFollowUpTasks, applySkillScores, linkTurnsToQuestions } from "./apply";
import { REPORT, REPORT_FAILED, REPORT_NOTHING_ASKED, REPORT_UNAVAILABLE } from "./config";
import { deliveryMetrics } from "./delivery";
import { clampScore, formatScore, overallScore, verdictFor, verdictLabel } from "./scoring";

/** FAILED with a reason, and the interview credit given back (docs/PHASE_8_PLAN.md § 1). */
async function failReport(sessionId: string, message: string) {
  await getDatabase().$transaction(async (tx) => {
    const { count } = await tx.feedbackReport.updateMany({
      where: { sessionId, status: { in: ["PENDING", "PROCESSING"] } },
      data: { status: "FAILED", error: message },
    });
    const credit = count ? await interviewCredit(tx, sessionId) : null;
    if (credit) await refundFailedCredit(credit.id, tx);
  });
}

async function loadSession(sessionId: string) {
  return getDatabase().interviewSession.findFirst({
    where: { id: sessionId, status: "COMPLETED", report: { status: "PROCESSING" } },
    select: {
      id: true, userId: true, type: true, focus: true, durationMin: true, plan: true, questionIndex: true,
      roadmapItemId: true, goalId: true,
      goal: { select: { targetRole: true } },
      roadmapItem: { select: { why: true, libraryModule: { select: { title: true } } } },
      turns: { orderBy: { index: "asc" }, select: { index: true, speaker: true, text: true, startMs: true, endMs: true } },
      artifacts: { where: { kind: "NOTE" }, orderBy: { atMs: "asc" }, select: { content: true, atMs: true } },
    },
  });
}

type LoadedSession = NonNullable<Awaited<ReturnType<typeof loadSession>>>;

/**
 * The AI must score exactly the asked questions. Where a question was asked
 * is only used for "Play from here", so a bad turn index is dropped instead
 * of failing the report.
 */
function checkOutput(output: FeedbackReportOutput, asked: { id: string }[], turns: LoadedSession["turns"]) {
  const ids = asked.map((question) => question.id);
  const answered = output.questions.map((question) => question.questionId);
  if (answered.length !== ids.length || new Set(answered).size !== ids.length || !ids.every((id) => answered.includes(id))) {
    throw new AiOutputError("interview.feedback", "scored questions don't match the asked questions");
  }
  const byIndex = new Map(turns.map((turn) => [turn.index, turn]));
  let previous = -1;
  return ids.map((id) => {
    const question = output.questions.find((entry) => entry.questionId === id)!;
    const turn = byIndex.get(question.askedAtTurn);
    const valid = turn?.speaker === "INTERVIEWER" && question.askedAtTurn > previous;
    if (valid) previous = question.askedAtTurn;
    return { ...question, score: clampScore(question.score), turnIndex: valid ? question.askedAtTurn : null, startMs: valid ? turn.startMs : null };
  });
}

async function writeReport(sessionId: string) {
  const db = getDatabase();
  const claimed = await db.feedbackReport.updateMany({
    where: { sessionId, status: { in: ["PENDING", "PROCESSING"] } },
    data: { status: "PROCESSING" },
  });
  if (!claimed.count) return { skipped: true } as const;
  const session = await loadSession(sessionId);
  if (!session) {
    // Reports only exist for COMPLETED sessions; settle the odd case instead of requeueing it forever.
    await failReport(sessionId, REPORT_FAILED);
    return { failed: true } as const;
  }

  const plan = interviewPlanSchema.safeParse(session.plan).data;
  const asked = plan?.questions.slice(0, Math.max(0, session.questionIndex)) ?? [];
  if (!asked.length || !session.turns.some((turn) => turn.speaker === "CANDIDATE")) {
    await failReport(sessionId, REPORT_NOTHING_ASKED);
    return { failed: true } as const;
  }
  const skills = await db.userSkill.findMany({
    where: { userId: session.userId }, take: 60, orderBy: { updatedAt: "desc" }, select: { name: true },
  });
  const document = {
    type: interviewTypeLabel(session.type), minutes: session.durationMin, focus: session.focus,
    targetRole: session.goal?.targetRole ?? null,
    roadmapItem: session.roadmapItem ? { title: session.roadmapItem.libraryModule.title, why: session.roadmapItem.why } : null,
    askedQuestions: asked.map(({ id, prompt, rubric, minutes }) => ({ id, prompt, rubric, minutes })),
    transcript: session.turns.map((turn) => ({ i: turn.index, speaker: turn.speaker, at: Math.round(turn.startMs / 1000), text: turn.text })),
    interviewerNotes: session.artifacts.flatMap(({ content }) => answerNoteSchema.safeParse(content).data ?? []),
    candidateSkills: skills.map((skill) => skill.name),
    followUpLimit: REPORT.maxFollowUps,
  };

  let result: Awaited<ReturnType<typeof runStructured<typeof feedbackReportSchema>>>;
  try {
    result = await runStructured({
      feature: "interview.feedback", prompt: interviewFeedbackPrompt, schema: feedbackReportSchema,
      schemaName: "interview_feedback", userId: session.userId, maxOutputTokens: 8_000, timeoutMs: 90_000,
      input: JSON.stringify(document).replaceAll("<", "\\u003c"),
    });
  } catch (error) {
    if (!(error instanceof AiUnavailableError)) throw error;
    await failReport(sessionId, REPORT_UNAVAILABLE);
    return { failed: true } as const;
  }
  const output = result.data;
  const questions = checkOutput(output, asked, session.turns);
  const minutes = new Map(asked.map((question) => [question.id, question.minutes]));
  const overall = overallScore(questions.map((question) => ({ score: question.score, minutes: minutes.get(question.questionId) ?? 1 })));
  const skillScores = output.skills
    .filter((skill) => skill.name.trim())
    .map((skill) => ({ name: skill.name.trim().slice(0, 80), score: clampScore(skill.score), evidence: skill.evidence.trim() }));
  const metrics = deliveryMetrics(session.turns);
  const label = session.focus ?? `${interviewTypeLabel(session.type).toLowerCase()} questions`;

  return db.$transaction(async (tx) => {
    const [report] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "FeedbackReport" WHERE "sessionId" = ${sessionId} AND status = 'PROCESSING' FOR UPDATE
    `;
    if (!report) return { skipped: true } as const;

    await tx.feedbackItem.deleteMany({ where: { reportId: report.id } });
    await tx.feedbackItem.createMany({
      data: questions.map((question) => ({
        reportId: report.id,
        questionId: question.questionId,
        skillName: question.skills[0]?.trim().slice(0, 80) || null,
        question: asked.find((entry) => entry.id === question.questionId)!.prompt,
        answerSummary: question.answerSummary,
        score: question.score,
        comment: question.comment,
        missing: question.missing.filter((point) => point.trim()),
        idealAnswer: question.idealAnswer,
        startMs: question.startMs,
      })),
    });
    await linkTurnsToQuestions(tx, sessionId, questions.flatMap((question) =>
      question.turnIndex === null ? [] : [{ questionId: question.questionId, turnIndex: question.turnIndex }]));
    await applySkillScores(tx, session.userId, sessionId, skillScores);
    const followUpItemId = await addFollowUpTasks(tx, {
      userId: session.userId, sessionId, roadmapItemId: session.roadmapItemId, label,
      promptVersion: result.promptVersion, tasks: output.followUps,
    });
    await tx.feedbackReport.update({
      where: { id: report.id },
      data: {
        status: "DONE", overallScore: overall, verdict: verdictFor(overall), summary: output.summary,
        strengths: output.strengths.filter((entry) => entry.trim()),
        improvements: output.improvements.filter((entry) => entry.point.trim()),
        deliveryMetrics: metrics as unknown as Prisma.InputJsonValue,
        skillScores, followUpItemId, promptVersion: result.promptVersion, error: null, completedAt: new Date(),
      },
    });
    if (session.goalId) await refreshReadiness(tx, session.goalId);
    return { done: true } as const;
  });
}

async function sendReportEmail(sessionId: string) {
  const session = await getDatabase().interviewSession.findFirst({
    where: { id: sessionId, report: { status: "DONE" } },
    select: {
      type: true, focus: true,
      user: { select: { email: true, emailVerified: true } },
      report: { select: { overallScore: true, verdict: true, improvements: true } },
    },
  });
  if (!session?.report || !session.user.emailVerified) return { sent: false };
  const improvements = session.report.improvements as { point?: string }[] | null;
  const origin = getServerEnv().BETTER_AUTH_URL.replace(/\/$/, "");
  const title = session.focus ?? `${interviewTypeLabel(session.type)} interview`;
  const score = formatScore(session.report.overallScore ?? 0);
  const verdict = verdictLabel(session.report.verdict) ?? "";
  await sendEmail({
    to: session.user.email,
    subject: `Your interview report: ${score}/10 · ${verdict}`,
    react: ReportReadyEmail({
      title, score, verdict, firstFix: improvements?.[0]?.point ?? null, url: `${origin}/interviews/${sessionId}`,
    }),
  });
  return { sent: true };
}

export const reportInterviewJob = inngest.createFunction({
  id: "interview-report",
  triggers: [interviewReportRequested],
  retries: REPORT.retries,
  concurrency: { key: "event.data.sessionId", limit: 1 },
  onFailure: async ({ event }) => failReport(event.data.event.data.sessionId, REPORT_FAILED),
}, async ({ event, step }) => {
  const { sessionId } = event.data;
  const result = await step.run("write-report", () => writeReport(sessionId));
  if ("done" in result) await step.run("send-report-email", () => sendReportEmail(sessionId));
  return result;
});
