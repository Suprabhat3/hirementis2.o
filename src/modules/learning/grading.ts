import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { runStructured } from "@/lib/ai";
import { taskGradePrompt } from "@/lib/ai/prompts/task-grade";
import type { QuizContent } from "@/lib/ai/schemas/library";
import { type PersonalTask, taskGradeSchema } from "@/lib/ai/schemas/tasks";

import { GRADING } from "./config";
import type { GradeFeedback } from "./types";

export function gradeQuiz(
  quiz: QuizContent,
  answers: Record<string, string>,
): Extract<GradeFeedback, { kind: "quiz" }> | null {
  if (!quiz.questions.length || Object.keys(answers).length !== quiz.questions.length) return null;

  const questions = [];
  for (const question of quiz.questions) {
    const selected = Object.hasOwn(answers, question.id)
      ? question.choices.find((choice) => choice.id === answers[question.id])
      : undefined;
    const answer = question.choices.find((choice) => choice.id === question.answerId);
    if (!selected || !answer) return null;
    questions.push({
      questionId: question.id,
      prompt: question.prompt,
      selected: selected.text,
      correctAnswer: answer.text,
      correct: selected.id === answer.id,
      explanation: question.explanation,
    });
  }
  const score = questions.filter((question) => question.correct).length / questions.length;
  return { kind: "quiz", score, passed: score >= GRADING.quizPassRatio, questions };
}

export async function gradeWithAi(
  input: {
    userId: string;
    task: PersonalTask;
    why: string;
    targetRole: string;
    submission: { answer: string; checklist?: boolean[] };
  },
  usageDb: Pick<Prisma.TransactionClient, "aiUsage">,
): Promise<{ feedback: Extract<GradeFeedback, { kind: "ai" }>; promptVer: string }> {
  const { userId, ...document } = input;
  const { data, promptVersion } = await runStructured({
    feature: "task.grade",
    prompt: taskGradePrompt,
    input: JSON.stringify(document).replaceAll("<", "\\u003c"),
    schema: taskGradeSchema,
    schemaName: "task_grade",
    userId,
    maxOutputTokens: 3000,
    timeoutMs: 40_000,
    usageDb,
  });
  const score = Math.max(0, Math.min(1, data.score));
  const grade = { ...data, score, checklist: input.task.type === "WRITTEN" ? [] : data.checklist };
  return { feedback: { kind: "ai", score, passed: score >= GRADING.aiPassScore, grade }, promptVer: promptVersion };
}
