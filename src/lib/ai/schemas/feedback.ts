import { z } from "zod";

import { personalTaskSchema } from "./tasks";

/** Output of interview.feedback (docs/PHASE_8_PLAN.md § 4.2). The overall score and verdict are worked out in code. */
export const feedbackReportSchema = z.object({
  summary: z.string().describe("Two or three sentences to the candidate as 'you': how the interview went overall."),
  questions: z.array(z.object({
    questionId: z.string().describe("The id of an asked question, exactly as given."),
    askedAtTurn: z.number().int().describe("The transcript index i of the interviewer turn where this question was asked."),
    score: z.number().describe("0 to 10 against the question's rubric. 5 means partly met."),
    answerSummary: z.string().describe("What the candidate actually said, in one or two sentences. Say so plainly if they didn't answer."),
    comment: z.string().describe("The most useful feedback on this answer, naming the fix."),
    missing: z.array(z.string()).describe("Rubric points or key ideas the answer missed. Empty if none."),
    idealAnswer: z.string().describe("A concise strong answer a well-prepared candidate could give in about a minute."),
    skills: z.array(z.string()).describe("One to three skill names this question tested."),
  })),
  skills: z.array(z.object({
    name: z.string().describe("Reuse a name from the candidate's skill list when it means the same thing."),
    score: z.number().describe("0 to 10, from the evidence in this interview only."),
    evidence: z.string().describe("One sentence citing what they said."),
  })).describe("Two to six skills this interview gave real evidence on."),
  strengths: z.array(z.string()).describe("Two to four specific things they did well."),
  improvements: z.array(z.object({
    point: z.string().describe("What to change, as a short imperative."),
    how: z.string().describe("How to do it next time, concretely."),
  })).describe("Two to four, most important first."),
  followUps: z.array(personalTaskSchema).describe("Zero to two short practice tasks for the weakest areas. Empty if the interview was strong throughout."),
});

export type FeedbackReportOutput = z.infer<typeof feedbackReportSchema>;
