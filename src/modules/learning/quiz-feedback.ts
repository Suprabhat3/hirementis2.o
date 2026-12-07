import type { Prisma } from "@/generated/prisma/client";

export function missedQuestions(feedback: Prisma.JsonValue) {
  if (!feedback || typeof feedback !== "object" || !("questions" in feedback) || !Array.isArray(feedback.questions)) return [];
  return feedback.questions.filter((question) =>
    question && typeof question === "object" && "correct" in question && question.correct === false);
}
