import "server-only";

import { inngest } from "@/inngest/client";
import { interviewPlanRequested } from "@/inngest/events";
import { AiOutputError, AiUnavailableError, runStructured } from "@/lib/ai";
import { interviewPlanPrompt } from "@/lib/ai/prompts/interview-plan";
import { interviewPlanSchema } from "@/lib/ai/schemas/interview";
import { taskGradeSchema } from "@/lib/ai/schemas/tasks";
import { getDatabase } from "@/lib/db";
import { refundFailedCredit } from "@/modules/credits/service";
import { missedQuestions } from "@/modules/learning/quiz-feedback";

import { QUESTION_COUNTS } from "./config";
import { interviewCredit } from "./queries";

async function failPlanning(sessionId: string, reason: string) {
  await getDatabase().$transaction(async (tx) => {
    const updated = await tx.interviewSession.updateMany({
      where: { id: sessionId, status: "PLANNING" }, data: { status: "FAILED", failureReason: reason },
    });
    const credit = updated.count ? await interviewCredit(tx, sessionId) : null;
    if (credit) await refundFailedCredit(credit.id, tx);
  });
}

const PLAN_FAILED = "We couldn’t prepare your interview. Please try again.";

export const planInterviewJob = inngest.createFunction({
  id: "interview-plan",
  triggers: [interviewPlanRequested],
  retries: 2,
  concurrency: { key: "event.data.sessionId", limit: 1 },
  onFailure: async ({ event }) => failPlanning(event.data.event.data.sessionId, PLAN_FAILED),
}, async ({ event, step }) => {
  const { sessionId, userId } = event.data;
  return step.run("plan-and-save", async () => {
    const db = getDatabase();
    const session = await db.interviewSession.findFirst({
      where: { id: sessionId, userId, status: "PLANNING" },
      select: {
        type: true, durationMin: true, focus: true, roadmapItemId: true,
        goal: { select: { targetRole: true } },
        roadmapItem: { select: { libraryModule: { select: { title: true, outline: true } } } },
      },
    });
    if (!session) return { skipped: true };
    const reservation = await interviewCredit(db, sessionId);
    if (reservation?.status !== "RESERVED" || (session.durationMin !== 10 && session.durationMin !== 20)) {
      await failPlanning(sessionId, PLAN_FAILED);
      return { failed: true };
    }
    const behavioral = session.type === "BEHAVIORAL";
    const [profile, skills, attempts] = await Promise.all([
      db.profile.findUnique({
        where: { userId },
        select: {
          headline: true, summary: true, yearsExperience: true, skillNames: true,
          experiences: behavioral ? { take: 8, select: { title: true, description: true, highlights: true } } : false,
          projects: behavioral ? { take: 8, select: { name: true, description: true, techStack: true, highlights: true } } : false,
        },
      }),
      db.userSkill.findMany({
        where: { userId }, take: 40, orderBy: { updatedAt: "desc" }, select: { name: true, level: true, confidence: true },
      }),
      session.roadmapItemId ? db.taskAttempt.findMany({
        where: { userId, score: { not: null }, task: { roadmapItemId: session.roadmapItemId } },
        take: 16, orderBy: { createdAt: "desc" }, select: { feedback: true, task: { select: { type: true } } },
      }) : [],
    ]);
    const weakPoints = attempts.flatMap(({ feedback, task }) => task.type === "QUIZ"
      ? missedQuestions(feedback)
      : taskGradeSchema.safeParse(feedback).data?.improvements ?? []);
    const [min, max] = QUESTION_COUNTS[session.durationMin];

    try {
      const { data: plan } = await runStructured({
        feature: "interview.plan", prompt: interviewPlanPrompt, schema: interviewPlanSchema,
        schemaName: "interview_plan", userId, maxOutputTokens: 4_000, timeoutMs: 45_000,
        input: JSON.stringify({
          type: session.type, minutes: session.durationMin, questionCount: { min, max },
          targetRole: session.goal?.targetRole, focus: session.focus, module: session.roadmapItem?.libraryModule,
          profile, skills, weakPoints,
        }),
      });
      const { questions } = plan;
      if (questions.length < min || questions.length > max ||
          questions.reduce((sum, question) => sum + question.minutes, 0) > session.durationMin ||
          new Set(questions.map(({ id }) => id)).size !== questions.length) {
        throw new AiOutputError("interview.plan", "question count, IDs or time budget did not meet the plan requirements");
      }
      await db.interviewSession.updateMany({
        where: { id: sessionId, status: "PLANNING" }, data: { plan, status: "READY" },
      });
      return { ready: true };
    } catch (error) {
      if (!(error instanceof AiUnavailableError)) throw error;
      await failPlanning(sessionId, "Interview preparation isn’t available right now. Please try again later.");
      return { failed: true };
    }
  });
});
