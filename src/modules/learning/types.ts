import type { ItemStatus, PrepareStatus, RoadmapStatus, TaskStatus, TaskType } from "@/generated/prisma/enums";
import type { FlashcardsContent, LessonContent, QuizContent } from "@/lib/ai/schemas/library";
import type { PersonalTask, TaskGrade } from "@/lib/ai/schemas/tasks";
import type { ProgressAward } from "@/modules/gamification/types";

export type QuizQuestion = Omit<QuizContent["questions"][number], "answerId" | "explanation">;

export type QuizResult = {
  questionId: string;
  prompt: string;
  selected: string;
  correctAnswer: string;
  correct: boolean;
  explanation: string;
};

export type GradeFeedback =
  | { kind: "quiz"; score: number; passed: boolean; questions: QuizResult[] }
  | { kind: "ai"; score: number; passed: boolean; grade: TaskGrade };

export type LearningActionState = {
  error?: string;
  success?: string;
  feedback?: GradeFeedback;
  /** XP, level and streak earned by a completing submission. */
  award?: ProgressAward;
};

export type TaskSummary = {
  id: string;
  title: string;
  type: TaskType;
  status: TaskStatus;
  required: boolean;
  reason: string | null;
  /** Set when an interview feedback report added this follow-up (Phase 8). */
  interviewId: string | null;
  estMinutes: number;
  /** XP for completing it (bonuses not included). */
  xp: number;
};

export type ItemView = {
  id: string;
  title: string;
  phase: number;
  phaseTitle: string | null;
  estHours: number | null;
  why: string;
  skip: string[];
  emphasise: string[];
  optional: boolean;
  status: ItemStatus;
  roadmapStatus: RoadmapStatus;
  prepareStatus: PrepareStatus;
  prepareRequestedAt: Date | null;
  canRetryStalePreparation: boolean;
  waitingOn: { id: string; title: string; status: ItemStatus }[];
  tasks: TaskSummary[];
  scores: { taskId: string; score: number }[];
  waitingForFollowUps: boolean;
};

export type TaskView = TaskSummary & {
  itemId: string;
  itemTitle: string;
  steps: TaskSummary[];
  moduleComplete: boolean;
  canSubmit: boolean;
  canReport: boolean;
  shared: boolean;
  feedback: GradeFeedback | null;
  content:
    | ({ type: "LESSON" } & LessonContent)
    | ({ type: "FLASHCARDS" } & FlashcardsContent)
    | { type: "QUIZ"; questions: QuizQuestion[] }
    | PersonalTask
    | null;
};
