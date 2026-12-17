import "server-only";
import { z } from "zod";
import { getDatabase } from "@/lib/db";
import { flashcardsContentSchema } from "@/lib/ai/schemas/library";
import { skillScoresSchema } from "@/modules/feedback/queries";
import { quizFeedbackSchema } from "@/modules/learning/queries";
import { localDay } from "@/modules/gamification/streak";
import { shift } from "@/modules/roadmap/schedule";
import { activity, skillTrend, type ReviewCard } from "./coaching";

const submission = z.object({
  ratings: z.array(z.object({ index: z.number().int(), rating: z.enum(["again", "got-it"]) })),
});

export async function loadCoach(
  userId: string,
  goalId: string | undefined,
  roadmapId: string | undefined,
  timezone: string,
  today: string,
) {
  const db = getDatabase();
  const dayOf = (date: Date) => localDay(date, timezone);
  const days = Array.from({ length: 7 }, (_, i) => shift(today, i - 6));
  // Include both edges of the local week, then bucket by local calendar day.
  const since = new Date(shift(today, -7));
  const [tasks, calls, reports, practice] = await Promise.all([
    db.task.findMany({
      where: { completedAt: { gte: since }, status: "COMPLETED", roadmapItem: { roadmap: { userId } } },
      select: { completedAt: true },
    }),
    db.interviewSession.findMany({
      where: { userId, status: "COMPLETED", createdAt: { gte: since } },
      select: { createdAt: true },
    }),
    db.feedbackReport.findMany({
      where: { session: { userId, goalId: goalId ?? null }, status: "DONE", overallScore: { not: null } },
      orderBy: [{ session: { createdAt: "desc" } }, { id: "desc" }],
      take: 10,
      select: { sessionId: true, session: { select: { createdAt: true } }, skillScores: true },
    }),
    roadmapId
      ? db.task.findMany({
          where: {
            roadmapItem: { roadmap: { userId, id: roadmapId }, status: { not: "SKIPPED" } },
            type: { in: ["QUIZ", "FLASHCARDS"] },
            status: { not: "SKIPPED" },
            attempts: { some: { userId } },
          },
          select: {
            type: true,
            libraryUnit: { select: { content: true } },
            attempts: {
              where: { userId },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              take: 1,
              select: { id: true, createdAt: true, submission: true, feedback: true },
            },
          },
        })
      : [],
  ]);
  const cards: ReviewCard[] = [];
  for (const task of practice) {
    const attempt = task.attempts[0];
    if (!attempt) continue;
    const due = shift(dayOf(attempt.createdAt), 1);
    if (task.type === "QUIZ") {
      const questions = quizFeedbackSchema.safeParse(attempt.feedback).data?.questions ?? [];
      questions.forEach((q, i) => {
        if (!q.correct)
          cards.push({
            id: attempt.id + "-" + i,
            due,
            kind: "Quiz",
            prompt: q.prompt,
            answer: q.correctAnswer,
            explanation: q.explanation,
          });
      });
    } else {
      const deck = flashcardsContentSchema.safeParse(task.libraryUnit?.content).data;
      const ratings = submission.safeParse(attempt.submission).data?.ratings ?? [];
      // Bring back cards that needed a repeat even if recalled on the second pass.
      const difficult = new Set(ratings.filter((r) => r.rating === "again").map((r) => r.index));
      deck?.cards.forEach((card, i) => {
        if (difficult.has(i))
          cards.push({ id: attempt.id + "-" + i, due, kind: "Flashcard", prompt: card.front, answer: card.back });
      });
    }
  }
  return {
    cards,
    skills: skillTrend(
      reports.map((report) => ({
        id: report.sessionId,
        day: dayOf(report.session.createdAt),
        skills: skillScoresSchema.safeParse(report.skillScores).data ?? [],
      })),
    ),
    week: activity(
      days,
      tasks.flatMap((t) => (t.completedAt ? [dayOf(t.completedAt)] : [])),
      calls.map((c) => dayOf(c.createdAt)),
    ),
  };
}
export type Coach = Awaited<ReturnType<typeof loadCoach>>;
