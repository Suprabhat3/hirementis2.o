import { z } from "zod";

export const interviewPlanSchema = z.object({
  opening: z.string().min(1).max(400),
  questions: z.array(z.object({
    id: z.string().min(1).max(50),
    prompt: z.string().min(1).max(600),
    why: z.string().min(1).max(400),
    followUps: z.array(z.string().min(1).max(400)).max(3),
    rubric: z.array(z.string().min(1).max(400)).min(1).max(6),
    minutes: z.number().int().min(1).max(10),
  })).min(3).max(8),
  closing: z.string().min(1).max(400),
});

export const answerNoteSchema = z.object({
  questionId: z.string().min(1).max(50),
  note: z.string().trim().min(1).max(2000),
  covered: z.array(z.string().max(400)).max(8),
});
