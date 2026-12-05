import { z } from "zod";

/*
 * Output schemas for library.dedupe, library.unit and library.verify
 * (IMPLEMENTATION_PLAN.md § 5.5). Library content is shared by every user,
 * so none of it may mention a particular person.
 */

export const dedupeVerdictSchema = z.object({
  sameAsId: z.string().nullable().describe("The id of the existing module that covers the same topic, or null."),
  reason: z.string(),
});

export type DedupeVerdict = z.infer<typeof dedupeVerdictSchema>;

const source = z.object({
  title: z.string(),
  url: z.string().describe("Official documentation or another primary source. Full https URL."),
});

export const lessonContentSchema = z.object({
  intro: z.string(),
  sections: z.array(z.object({ heading: z.string(), body: z.string().describe("Markdown. Code in fenced blocks.") })),
  keyPoints: z.array(z.string()),
  sources: z.array(source).describe("At least one."),
});

export const quizContentSchema = z.object({
  questions: z.array(
    z.object({
      id: z.string().describe('"q1", "q2", …'),
      prompt: z.string(),
      choices: z.array(z.object({ id: z.string().describe('"a", "b", …'), text: z.string() })),
      answerId: z.string(),
      explanation: z.string().describe("Why the answer is right and the common wrong choice is wrong."),
    }),
  ),
});

export const flashcardsContentSchema = z.object({
  cards: z.array(z.object({ front: z.string(), back: z.string() })),
});

export type LessonContent = z.infer<typeof lessonContentSchema>;
export type QuizContent = z.infer<typeof quizContentSchema>;
export type FlashcardsContent = z.infer<typeof flashcardsContentSchema>;

/** Address questions by position so older quizzes with repeated IDs still work. */
export function readQuizForAttempt(value: unknown): QuizContent | undefined {
  const quiz = quizContentSchema.safeParse(value).data;
  if (!quiz) return undefined;
  return {
    questions: quiz.questions.map((question, index) => {
      const seen = new Set<string>();
      const choices = question.choices.filter((choice) => {
        if (seen.has(choice.id)) return false;
        seen.add(choice.id);
        return true;
      });
      return { ...question, id: `q${index + 1}`, choices };
    }),
  };
}

/** LibraryUnit.content, tagged by the unit's type. */
export type UnitContent =
  | ({ type: "LESSON" } & LessonContent)
  | ({ type: "QUIZ" } & QuizContent)
  | ({ type: "FLASHCARDS" } & FlashcardsContent);

export const quizVerdictSchema = z.object({
  ok: z.boolean(),
  problems: z.array(z.object({ questionId: z.string(), problem: z.string(), fix: z.string() })),
});

export type QuizVerdict = z.infer<typeof quizVerdictSchema>;
