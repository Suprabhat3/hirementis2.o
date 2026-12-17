import "server-only";

import { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import { flashcardsContentSchema, lessonContentSchema, readQuizForAttempt } from "@/lib/ai/schemas/library";
import { personalTaskSchema, taskGradeSchema } from "@/lib/ai/schemas/tasks";
import { getDatabase } from "@/lib/db";
import { readFocus, readPlan } from "@/modules/roadmap/context";

import { ADAPT, PREPARE_RETRY_MS } from "./config";
import type { GradeFeedback, ItemView, TaskSummary, TaskView } from "./types";

export const taskSelect = {
  id: true, type: true, order: true, status: true, required: true, reason: true, content: true, xp: true,
  interviewSessionId: true, libraryUnit: { select: { title: true } },
} satisfies Prisma.TaskSelect;

type SummaryRow = Prisma.TaskGetPayload<{ select: typeof taskSelect }>;

export function summarise(task: SummaryRow): TaskSummary {
  const content = personalTaskSchema.safeParse(task.content).data;
  const sharedMinutes = { LESSON: 15, QUIZ: 10, FLASHCARDS: 5, PROJECT: 90, WRITTEN: 20, PRACTICE: 20 };
  return {
    id: task.id,
    type: task.type,
    title: task.libraryUnit?.title ?? content?.title ?? "Learning task",
    status: task.status,
    required: task.required,
    reason: task.reason,
    interviewId: task.interviewSessionId,
    estMinutes: content ? Math.max(1, Math.round(content.estMinutes)) : sharedMinutes[task.type],
    xp: task.xp,
  };
}

export async function loadItemView(userId: string, itemId: string): Promise<ItemView | null> {
  const db = getDatabase();
  const item = await db.roadmapItem.findFirst({
    where: { id: itemId, roadmap: { userId } },
    include: {
      libraryModule: { select: { title: true, units: { select: { title: true } } } },
      roadmap: { select: { status: true, plan: true } },
      tasks: {
        orderBy: { order: "asc" },
        select: {
          ...taskSelect, adaptedFromId: true,
          attempts: { where: { userId, score: { not: null } }, orderBy: { score: "desc" }, take: 1, select: { score: true } },
        },
      },
    },
  });
  if (!item) return null;
  const waiting = item.status === "LOCKED" && item.dependsOn.length
    ? await db.roadmapItem.findMany({
        where: { roadmapId: item.roadmapId, id: { in: item.dependsOn }, status: { notIn: ["COMPLETED", "SKIPPED"] } },
        orderBy: { order: "asc" },
        select: { id: true, status: true, libraryModule: { select: { title: true } } },
      })
    : [];
  const focus = readFocus(item.focus);
  const unitTitles = new Set(item.libraryModule.units.map((unit) => unit.title.trim().toLowerCase()));
  const canAdapt = item.roadmap.status === "ACTIVE" && ["IN_PROGRESS", "COMPLETED"].includes(item.status)
    // Interview follow-ups (Phase 8) have their own limit, so they don't count here.
    && item.tasks.filter((task) => !task.required && !task.interviewSessionId).length < ADAPT.maxFollowUpsPerItem;
  const waitingForFollowUps = canAdapt && await hasPendingAdaptation(userId, item.tasks);
  return {
    id: item.id,
    title: item.libraryModule.title,
    phase: item.phase,
    phaseTitle: readPlan(item.roadmap.plan)?.phases.find((phase) => phase.index === item.phase)?.title ?? null,
    estHours: item.estHours,
    why: item.why,
    skip: focus.skip.filter((title) => unitTitles.has(title.trim().toLowerCase())),
    emphasise: focus.emphasise,
    optional: item.optional,
    status: item.status,
    roadmapStatus: item.roadmap.status,
    prepareStatus: item.tasks.length ? "READY" : item.prepareStatus,
    prepareRequestedAt: item.prepareRequestedAt,
    canRetryStalePreparation: !item.prepareRequestedAt || Date.now() - item.prepareRequestedAt.getTime() >= PREPARE_RETRY_MS,
    waitingOn: waiting.map((entry) => ({ id: entry.id, title: entry.libraryModule.title, status: entry.status })),
    tasks: item.tasks.map(summarise),
    waitingForFollowUps,
    scores: item.tasks.flatMap((task) => {
      const score = task.attempts[0]?.score;
      return score == null ? [] : [{ taskId: task.id, score }];
    }),
  };
}

async function hasPendingAdaptation(userId: string, tasks: { id: string; adaptedFromId: string | null }[]) {
  if (!tasks.length) return false;
  const attempts = await getDatabase().taskAttempt.findMany({
    where: {
      userId,
      taskId: { in: tasks.map((task) => task.id) },
      OR: [
        { id: { in: tasks.flatMap((task) => task.adaptedFromId ?? []) } },
        // Matches adapt-job: failed retakes of completed tasks get no follow-up, so don't wait for one.
        { passed: false, score: { not: null }, createdAt: { gte: new Date(Date.now() - 90_000) }, task: { status: { not: "COMPLETED" } } },
      ],
    },
    select: { id: true, taskId: true },
  });
  const adaptedAttempts = new Set(tasks.flatMap((task) => task.adaptedFromId ?? []));
  const adaptedTasks = new Set(attempts.filter((attempt) => adaptedAttempts.has(attempt.id)).map((attempt) => attempt.taskId));
  return attempts.some((attempt) => !adaptedTasks.has(attempt.taskId));
}

export async function loadTaskView(userId: string, itemId: string, taskId: string): Promise<TaskView | null> {
  const db = getDatabase();
  const task = await db.task.findFirst({
    where: { id: taskId, roadmapItemId: itemId, roadmapItem: {
      roadmap: { userId }, status: { in: ["IN_PROGRESS", "COMPLETED", "SKIPPED"] },
    } },
    select: {
      ...taskSelect,
      libraryUnit: { select: { title: true, content: true } },
      roadmapItem: { select: { status: true, libraryModule: { select: { title: true } }, roadmap: { select: { status: true } } } },
      attempts: { where: { userId, score: { not: null } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { feedback: true, score: true, passed: true } },
    },
  });
  if (!task) return null;
  const steps = await db.task.findMany({
    where: { roadmapItemId: itemId },
    orderBy: { order: "asc" },
    select: taskSelect,
  });
  const active = task.roadmapItem.roadmap.status === "ACTIVE";
  const shared = task.libraryUnit !== null;
  return {
    ...summarise(task),
    itemId,
    itemTitle: task.roadmapItem.libraryModule.title,
    steps: steps.map(summarise),
    moduleComplete: task.roadmapItem.status === "COMPLETED",
    canSubmit: active && task.roadmapItem.status !== "SKIPPED" && task.status !== "SKIPPED",
    canReport: active && shared,
    shared,
    feedback: readFeedback(task.type, task.attempts[0]),
    content: publicContent(task),
  };
}

export const quizFeedbackSchema = z.object({
  questions: z.array(z.object({
    questionId: z.string(),
    prompt: z.string(),
    selected: z.string(),
    correctAnswer: z.string(),
    correct: z.boolean(),
    explanation: z.string(),
  })),
});

function readFeedback(type: SummaryRow["type"], attempt?: { feedback: Prisma.JsonValue; score: number | null; passed: boolean }): GradeFeedback | null {
  if (attempt?.score == null) return null;
  const { score, passed, feedback } = attempt;
  if (type === "QUIZ") {
    const result = quizFeedbackSchema.safeParse(feedback);
    return result.success ? { kind: "quiz", score, passed, questions: result.data.questions } : null;
  }
  const grade = taskGradeSchema.safeParse(feedback).data;
  return grade ? { kind: "ai", score, passed, grade } : null;
}

function publicContent(task: SummaryRow & { libraryUnit: { title: string; content: Prisma.JsonValue } | null }): TaskView["content"] {
  const shared = task.libraryUnit?.content;
  switch (task.type) {
    case "LESSON": {
      const lesson = lessonContentSchema.safeParse(shared).data;
      return lesson ? { type: "LESSON", ...lesson } : null;
    }
    case "FLASHCARDS": {
      const deck = flashcardsContentSchema.safeParse(shared).data;
      return deck ? { type: "FLASHCARDS", ...deck } : null;
    }
    case "QUIZ": {
      const quiz = readQuizForAttempt(shared);
      return quiz ? { type: "QUIZ", questions: quiz.questions.map(({ id, prompt, choices }) => ({ id, prompt, choices })) } : null;
    }
    default: {
      const taskContent = personalTaskSchema.safeParse(task.content).data;
      return taskContent?.type === task.type ? taskContent : null;
    }
  }
}

export type TodayTask = TaskSummary & { itemId: string; itemTitle: string };
export type TodayView =
  | { kind: "tasks"; tasks: TodayTask[] }
  | { kind: "start"; item: { id: string; title: string; estHours: number | null } }
  | { kind: "waiting" }
  | { kind: "done" };

/** The dashboard's "Today": the next few open tasks of started items, else the next item to start (PHASE_6_PLAN § 5.1). */
export async function loadTodayView(userId: string, roadmapId: string, limit = 3): Promise<TodayView> {
  const db = getDatabase();
  const where = { id: roadmapId, userId, status: "ACTIVE" as const };
  const tasks = await db.task.findMany({
    where: {
      status: { in: ["TODO", "IN_PROGRESS"] },
      roadmapItem: { status: "IN_PROGRESS", roadmap: where },
    },
    orderBy: [{ required: "desc" }, { roadmapItem: { order: "asc" } }, { order: "asc" }],
    take: limit,
    select: {
      ...taskSelect,
      roadmapItem: { select: { id: true, libraryModule: { select: { title: true } } } },
    },
  });
  if (tasks.length) {
    return {
      kind: "tasks",
      tasks: tasks.map((task) => ({
        ...summarise(task),
        itemId: task.roadmapItem.id,
        itemTitle: task.roadmapItem.libraryModule.title,
      })),
    };
  }
  const next = await db.roadmapItem.findFirst({
    where: { status: { in: ["AVAILABLE", "IN_PROGRESS"] }, roadmap: where },
    orderBy: { order: "asc" },
    select: { id: true, estHours: true, libraryModule: { select: { title: true } } },
  });
  if (next) return { kind: "start", item: { id: next.id, title: next.libraryModule.title, estHours: next.estHours } };
  const open = await db.roadmapItem.count({ where: { status: "LOCKED", roadmap: where } });
  return open ? { kind: "waiting" } : { kind: "done" };
}
