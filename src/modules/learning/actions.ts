"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import type { TaskType } from "@/generated/prisma/enums";
import { inngest } from "@/inngest/client";
import { taskGraded } from "@/inngest/events";
import { flashcardsContentSchema, lessonContentSchema, readQuizForAttempt } from "@/lib/ai/schemas/library";
import { personalTaskSchema } from "@/lib/ai/schemas/tasks";
import { getDatabase } from "@/lib/db";
import { DAILY_LIMITS } from "@/modules/credits/plans";
import type { ProgressAward } from "@/modules/gamification/types";
import { requireUserId } from "@/modules/onboarding/queries";

import { DAY_MS, GRADING } from "./config";
import { gradeQuiz, gradeWithAi } from "./grading";
import { completeTask, lockActiveItem } from "./progress";
import type { GradeFeedback, LearningActionState } from "./types";

const UNAVAILABLE = { error: "This task is unavailable." };
const completed = { success: "Task completed." };
const reviewUnavailable = { error: "Your answer could not be reviewed right now. Submit it again in a moment." };
/** TaskAttempt.promptVer of a review that's still being graded. */
const PENDING_REVIEW = "pending";
/** Longer than the task.grade timeout, so a crashed review stops blocking new ones. */
const PENDING_REVIEW_MS = 90_000;
const flashcardRatingsSchema = z.array(z.object({
  index: z.number().int().nonnegative(),
  rating: z.enum(["got-it", "again"]),
}));

function findTask(db: Prisma.TransactionClient, userId: string, taskId: string, types?: TaskType[]) {
  return db.task.findFirst({
    where: {
      id: taskId,
      type: types ? { in: types } : undefined,
      roadmapItem: {
        status: { in: ["IN_PROGRESS", "COMPLETED"] },
        roadmap: { userId, status: "ACTIVE" },
      },
    },
    select: {
      id: true,
      type: true,
      status: true,
      required: true,
      content: true,
      roadmapItemId: true,
      libraryUnit: { select: { content: true } },
      roadmapItem: {
        select: { why: true, roadmap: { select: { goal: { select: { targetRole: true } } } } },
      },
    },
  });
}

type TaskForAttempt = NonNullable<Awaited<ReturnType<typeof findTask>>>;

async function findLockedTask(tx: Prisma.TransactionClient, userId: string, task: TaskForAttempt) {
  if (!(await lockActiveItem(tx, task.roadmapItemId, userId))) return null;
  const latest = await findTask(tx, userId, task.id, [task.type]);
  return latest?.status === "SKIPPED" ? null : latest;
}

async function saveAttempt(
  tx: Prisma.TransactionClient,
  task: TaskForAttempt,
  userId: string,
  submission: Prisma.InputJsonValue,
  feedback?: GradeFeedback,
  promptVer?: string,
  /** A pending review placeholder to fill in instead of creating a new attempt. */
  pendingAttemptId?: string,
) {
  const passed = feedback?.passed ?? true;
  const data = {
    submission,
    passed,
    score: feedback?.score,
    feedback: feedback?.kind === "quiz" ? { questions: feedback.questions } : feedback?.grade,
    promptVer,
  };
  const attempt = pendingAttemptId
    ? await tx.taskAttempt.update({ where: { id: pendingAttemptId }, data, select: { id: true } })
    : await tx.taskAttempt.create({ data: { ...data, taskId: task.id, userId }, select: { id: true } });
  let award: ProgressAward | null = null;
  if (passed) {
    award = await completeTask(tx, task.id, task.roadmapItemId, userId);
  } else if (task.status === "TODO") {
    await tx.task.update({ where: { id: task.id }, data: { status: "IN_PROGRESS" } });
  }
  return { attemptId: attempt.id, award };
}

type SavedAttempt = Awaited<ReturnType<typeof saveAttempt>>;

function refreshTask(task: TaskForAttempt) {
  const itemPath = `/roadmap/items/${task.roadmapItemId}`;
  revalidatePath("/dashboard");
  revalidatePath("/roadmap");
  revalidatePath(itemPath);
  revalidatePath(`${itemPath}/tasks/${task.id}`);
}

async function deliverFeedback(task: TaskForAttempt, userId: string, { attemptId, award }: SavedAttempt, feedback: GradeFeedback) {
  if (!feedback.passed) {
    try {
      await inngest.send(taskGraded.create({ attemptId, userId }, { id: `task-graded:${attemptId}` }));
    } catch (error) {
      // The saved grade is still valid if the background dispatcher is down.
      console.error("[learning] Could not queue a task follow-up.", error);
    }
  }
  refreshTask(task);
  return award ? { feedback, award } : { feedback };
}

async function finishUngraded(
  taskId: string,
  type: "LESSON" | "FLASHCARDS",
  readSubmission: (task: TaskForAttempt) => Prisma.InputJsonValue | null,
): Promise<LearningActionState> {
  const db = getDatabase();
  const userId = await requireUserId();
  const task = await findTask(db, userId, taskId, [type]);
  if (!task) return UNAVAILABLE;

  const result = await db.$transaction(async (tx) => {
    const current = await findLockedTask(tx, userId, task);
    if (!current) return UNAVAILABLE;
    if (current.status === "COMPLETED") return completed;
    const submission = readSubmission(current);
    if (submission === null) {
      return { error: type === "FLASHCARDS" ? "Review every flashcard before finishing." : "This lesson is unavailable." };
    }
    const { award } = await saveAttempt(tx, current, userId, submission);
    return award ? { ...completed, award } : completed;
  });
  if ("success" in result) refreshTask(task);
  return result;
}

export async function markLessonDone(taskId: string): Promise<LearningActionState> {
  return finishUngraded(taskId, "LESSON", (task) =>
    lessonContentSchema.safeParse(task.libraryUnit?.content).success ? { read: true } : null);
}

export async function finishFlashcards(taskId: string, _previous: LearningActionState, form: FormData): Promise<LearningActionState> {
  return finishUngraded(taskId, "FLASHCARDS", (task) => {
    const deck = flashcardsContentSchema.safeParse(task.libraryUnit?.content).data;
    const raw = form.get("ratings");
    if (!deck || typeof raw !== "string" || raw.length > Math.max(2, deck.cards.length * 100)) return null;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
    const ratings = flashcardRatingsSchema.safeParse(parsed).data;
    if (!ratings || ratings.length < deck.cards.length || ratings.length > deck.cards.length * 2) return null;

    const firstPass = ratings.slice(0, deck.cards.length);
    const secondPass = ratings.slice(deck.cards.length);
    const repeats = new Set(firstPass.filter(({ rating }) => rating === "again").map(({ index }) => index));
    const allSeen = new Set(firstPass.map(({ index }) => index)).size === deck.cards.length
      && firstPass.every(({ index }) => index < deck.cards.length);
    if (!allSeen || secondPass.length !== repeats.size || !secondPass.every(({ index }) => repeats.delete(index))) return null;
    return { ratings };
  });
}

export async function submitQuiz(taskId: string, _previous: LearningActionState, form: FormData): Promise<LearningActionState> {
  const db = getDatabase();
  const userId = await requireUserId();
  const task = await findTask(db, userId, taskId, ["QUIZ"]);
  if (!task || task.status === "SKIPPED") return UNAVAILABLE;
  const quiz = readQuizForAttempt(task.libraryUnit?.content);
  if (!quiz) return { error: "This quiz is unavailable." };

  const answers = Object.fromEntries(quiz.questions.flatMap(({ id }) => {
    const selected = form.getAll(`answer-${id}`);
    return selected.length === 1 && typeof selected[0] === "string" ? [[id, selected[0]]] : [];
  }));
  const feedback = gradeQuiz(quiz, answers);
  if (!feedback) return { error: "Choose one answer for every question." };

  const saved = await db.$transaction(async (tx) => {
    const current = await findLockedTask(tx, userId, task);
    return current ? saveAttempt(tx, current, userId, { answers }, feedback) : null;
  });
  return saved ? deliverFeedback(task, userId, saved, feedback) : UNAVAILABLE;
}

export async function submitWritten(taskId: string, _previous: LearningActionState, form: FormData): Promise<LearningActionState> {
  return submitForReview(taskId, form, ["WRITTEN", "PRACTICE"]);
}

export async function submitProject(taskId: string, _previous: LearningActionState, form: FormData): Promise<LearningActionState> {
  return submitForReview(taskId, form, ["PROJECT"]);
}

async function submitForReview(taskId: string, form: FormData, types: TaskType[]): Promise<LearningActionState> {
  const userId = await requireUserId();
  const db = getDatabase();
  const task = await findTask(db, userId, taskId, types);
  if (!task || task.status === "SKIPPED") return UNAVAILABLE;
  const brief = personalTaskSchema.safeParse(task.content).data;
  if (!brief || brief.type !== task.type) return UNAVAILABLE;

  const isProject = task.type === "PROJECT";
  const maxChars = isProject ? GRADING.projectWriteUpMaxChars : GRADING.writtenMaxChars;
  const answer = form.get("answer");
  if (typeof answer !== "string" || !answer.trim() || answer.length > maxChars) {
    return { error: `Enter your ${isProject ? "write-up" : "answer"} using up to ${maxChars.toLocaleString("en-US")} characters.` };
  }

  const checked = new Set(form.getAll("checklist"));
  const checklist = brief.checklist.map((_, index) => checked.delete(String(index)));
  if (isProject && checked.size) return { error: "Review the project checklist and submit again." };
  const rawLink = isProject ? form.get("link") : null;
  const link = typeof rawLink === "string" ? rawLink.trim() : "";
  if (rawLink !== null && (typeof rawLink !== "string" || (link && !isHttpsLink(link)))) {
    return { error: "Enter a valid HTTPS link, or leave the link blank." };
  }
  const answerForReview = { answer: answer.trim(), ...(isProject ? { checklist } : {}) };
  const submission = { ...answerForReview, ...(link ? { link } : {}) };

  // 1. Claim the review in a short transaction: one review in flight per
  //    learner, within the daily limit, on a task they can still submit.
  let claim: { attemptId: string } | LearningActionState;
  try {
    claim = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`task.grade:${userId}`}, 0))`;
      const inFlight = await tx.taskAttempt.count({
        where: { userId, promptVer: PENDING_REVIEW, createdAt: { gte: new Date(Date.now() - PENDING_REVIEW_MS) } },
      });
      if (inFlight) return { error: "A review is already in progress. Submit again when it finishes." };

      const used = await tx.aiUsage.count({
        where: { userId, feature: "task.grade", createdAt: { gte: new Date(Date.now() - DAY_MS) } },
      });
      if (used >= DAILY_LIMITS.grades) {
        return { error: `You've used today's ${DAILY_LIMITS.grades} reviews. Your answer is still here; submit it again tomorrow.` };
      }
      const available = await findTask(tx, userId, taskId, types);
      if (!available || available.status === "SKIPPED") return UNAVAILABLE;

      // A placeholder attempt (no score) marks the review as in flight; it's
      // filled in or deleted below, and ignored once older than PENDING_REVIEW_MS.
      const pending = await tx.taskAttempt.create({
        data: { taskId: task.id, userId, submission, passed: false, promptVer: PENDING_REVIEW },
        select: { id: true },
      });
      return { attemptId: pending.id };
    });
  } catch (error) {
    console.error("[learning] Could not start a task review.", error instanceof Error ? error.name : typeof error);
    return reviewUnavailable;
  }
  if (!("attemptId" in claim)) return claim;
  const { attemptId } = claim;
  const discard = () => db.taskAttempt.deleteMany({ where: { id: attemptId, promptVer: PENDING_REVIEW } }).catch(() => undefined);

  // 2. Grade with no transaction or connection held open during the AI call.
  //    Usage is written through the client so a failed meter write fails the review.
  let review: Awaited<ReturnType<typeof gradeWithAi>>;
  try {
    review = await gradeWithAi({
      userId,
      task: brief,
      why: task.roadmapItem.why,
      targetRole: task.roadmapItem.roadmap.goal.targetRole,
      submission: answerForReview,
    }, db);
  } catch (error) {
    // An unusable response can still consume a metered review.
    console.error("[learning] Could not review a task.", error instanceof Error ? error.name : typeof error);
    await discard();
    return reviewUnavailable;
  }

  // 3. Save the grade on the placeholder and complete the task if it passed.
  try {
    const { feedback, promptVer } = review;
    const saved = await db.$transaction(async (tx) => {
      const current = await findLockedTask(tx, userId, task);
      return current ? saveAttempt(tx, current, userId, submission, feedback, promptVer, attemptId) : null;
    });
    if (!saved) {
      await discard();
      return UNAVAILABLE;
    }
    return deliverFeedback(task, userId, saved, feedback);
  } catch (error) {
    console.error("[learning] Could not save a task review.", error instanceof Error ? error.name : typeof error);
    await discard();
    return reviewUnavailable;
  }
}

function isHttpsLink(value: string) {
  if (value.length > 2048 || !value.toLowerCase().startsWith("https://")) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export async function skipTask(taskId: string): Promise<LearningActionState> {
  const userId = await requireUserId();
  const db = getDatabase();
  const task = await findTask(db, userId, taskId);
  if (!task) return UNAVAILABLE;

  const skipped = await db.$transaction(async (tx) => {
    const current = await findLockedTask(tx, userId, task);
    if (!current || current.required || current.status === "COMPLETED") return false;
    await tx.task.update({ where: { id: current.id }, data: { status: "SKIPPED" } });
    return true;
  });
  if (!skipped) return { error: "This task cannot be skipped." };
  refreshTask(task);
  return { success: "Task skipped." };
}
