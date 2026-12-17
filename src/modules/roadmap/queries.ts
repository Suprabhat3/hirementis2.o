import "server-only";
import { summarise, taskSelect } from "@/modules/learning/queries";

import { runStructured } from "@/lib/ai";
import { roadmapQuestionsPrompt } from "@/lib/ai/prompts/roadmap-questions";
import {
  quickCheckSchema,
  type QuickCheckQuestion,
  type QuickCheckRecord,
} from "@/lib/ai/schemas/roadmap";
import { getDatabase } from "@/lib/db";
import { DAILY_LIMITS } from "@/modules/credits/plans";
import { JOB_FAILED } from "@/modules/jobs/config";
import { readParsedJob } from "@/modules/jobs/read";

import { buildProfileDocument, goalKey, readFocus, readPlan, readQuickCheck } from "./context";
import type { QuickCheckView, RoadmapItemView, RoadmapView } from "./types";

const DAY_MS = 86_400_000;
/** A post still unread after this long was lost (the job never ran): it's failed so the user can save it again. */
const JOB_STALE_MS = 10 * 60_000;

/**
 * The quick check for the user's active goal. Returns stored questions when
 * they were written for the current goal text; otherwise writes new ones with
 * roadmap.questions (subject to DAILY_LIMITS.quickChecks) and stores them on
 * Goal.quickCheck. Never throws for AI problems: returns "unavailable".
 * A JD goal waits for its post to be read first ("reading-job" / "job-failed").
 */
export async function loadQuickCheck(userId: string): Promise<QuickCheckView> {
  const db = getDatabase();
  const goal = await db.goal.findFirst({
    where: { userId, isActive: true },
    select: {
      id: true,
      targetRole: true,
      hoursPerWeek: true,
      targetDate: true,
      notes: true,
      quickCheck: true,
      jobDescriptionId: true,
      jobDescription: { select: { status: true, parsed: true, error: true, updatedAt: true } },
      roadmaps: { where: { status: { in: ["PLANNING", "ACTIVE"] } }, select: { id: true }, take: 1 },
    },
  });
  if (!goal) return { kind: "no-goal" };
  // A FAILED (refunded) roadmap doesn't count: the user can try again.
  if (goal.roadmaps.length) return { kind: "has-roadmap" };

  const posted = goal.jobDescription;
  if (posted && (posted.status === "PENDING" || posted.status === "PROCESSING")) {
    if (Date.now() - posted.updatedAt.getTime() < JOB_STALE_MS) return { kind: "reading-job" };
    await db.jobDescription.updateMany({
      where: { id: goal.jobDescriptionId!, status: { in: ["PENDING", "PROCESSING"] } },
      data: { status: "FAILED", error: JOB_FAILED },
    });
    return { kind: "job-failed", error: JOB_FAILED };
  }
  const job = posted ? readParsedJob(posted.parsed) : null;
  if (posted && !job) return { kind: "job-failed", error: posted.error ?? JOB_FAILED };

  const view = { id: goal.id, targetRole: goal.targetRole, hoursPerWeek: goal.hoursPerWeek, targetDate: goal.targetDate, job };
  const short = { id: goal.id, targetRole: goal.targetRole, job };
  const key = goalKey(goal.targetRole, goal.notes, goal.jobDescriptionId);

  const stored = readQuickCheck(goal.quickCheck);
  if (stored && stored.goalKey === key) {
    return { kind: "ready", goal: view, questions: stored.questions, answers: stored.answers };
  }

  const written = await db.aiUsage.count({
    where: { userId, feature: "roadmap.questions", createdAt: { gte: new Date(Date.now() - DAY_MS) } },
  });
  if (written >= DAILY_LIMITS.quickChecks) return { kind: "rate-limited", goal: short };

  try {
    const { data, promptVersion } = await runStructured({
      feature: "roadmap.questions",
      prompt: roadmapQuestionsPrompt,
      input: await buildProfileDocument(userId, goal.id),
      schema: quickCheckSchema,
      schemaName: "quick_check",
      userId,
    });
    const questions = tidyQuestions(data.questions);
    if (questions.length < 4) return { kind: "unavailable", goal: short };

    const record: QuickCheckRecord = { promptVersion, goalKey: key, questions, answers: {}, answeredAt: null };
    await db.goal.update({ where: { id: goal.id }, data: { quickCheck: record } });
    return { kind: "ready", goal: view, questions, answers: {} };
  } catch (error) {
    // The quick check is a help, not a gate: without it the user can still plan.
    console.error("[roadmap] Could not write the quick check.", error);
    return { kind: "unavailable", goal: short };
  }
}

/** Keep 4–6 questions with 3–5 choices each, dropping repeats and blanks. */
function tidyQuestions(questions: QuickCheckQuestion[]) {
  const seen = new Set<string>();
  const kept: QuickCheckQuestion[] = [];
  for (const question of questions) {
    const id = question.id.trim();
    if (!id || !question.prompt.trim() || seen.has(id)) continue;
    const choiceIds = new Set<string>();
    const choices = question.choices.filter((choice) => {
      const ok = choice.id.trim() && choice.label.trim() && !choiceIds.has(choice.id);
      choiceIds.add(choice.id);
      return ok;
    });
    if (choices.length < 3) continue;
    seen.add(id);
    kept.push({ id, prompt: question.prompt.trim(), choices: choices.slice(0, 5) });
    if (kept.length === 6) break;
  }
  return kept;
}

/**
 * Which roadmap /roadmap and the dashboard show for the active goal: the
 * newest that isn't ARCHIVED, except while a rebuild is in flight or just
 * failed. Then the roadmap still in use (ACTIVE) is shown instead:
 *
 * - rebuild PLANNING → the ACTIVE one with `rebuilding: true`;
 * - rebuild FAILED → the ACTIVE one with `failureReason` set to the rebuild's
 *   reason. The page reads "failureReason on an ACTIVE roadmap" as "your
 *   rebuild failed and the credit was refunded"; the roadmap itself is fine.
 *   It shows for a day after the rebuild started, then the roadmap shows alone.
 */
async function pickRoadmap(userId: string) {
  const db = getDatabase();
  const goal = await db.goal.findFirst({
    where: { userId, isActive: true },
    select: { id: true, targetRole: true, hoursPerWeek: true, targetDate: true },
  });
  if (!goal) return null;

  const newest = await db.roadmap.findFirst({
    where: { userId, goalId: goal.id, status: { not: "ARCHIVED" } },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, rebuiltFromId: true, failureReason: true, createdAt: true },
  });
  if (!newest) return null;

  if (newest.rebuiltFromId && (newest.status === "PLANNING" || newest.status === "FAILED")) {
    const inUse = await db.roadmap.findFirst({
      where: { id: newest.rebuiltFromId, userId, status: "ACTIVE" },
      select: { id: true },
    });
    if (inUse) {
      if (newest.status === "PLANNING") return { goal, roadmapId: inUse.id, rebuilding: true, rebuildFailure: null };
      // The notice is news for a day; after that the credit is long back and nothing needs doing.
      const recent = Date.now() - newest.createdAt.getTime() < DAY_MS;
      return { goal, roadmapId: inUse.id, rebuilding: false, rebuildFailure: recent ? newest.failureReason : null };
    }
  }
  return { goal, roadmapId: newest.id, rebuilding: false, rebuildFailure: null };
}

/**
 * The roadmap to show at /roadmap: for the active goal, the newest roadmap
 * that isn't ARCHIVED. While a rebuild is PLANNING, returns the roadmap still
 * in use with `rebuilding: true`. Null when there's none.
 */
export async function loadRoadmapView(userId: string): Promise<RoadmapView | null> {
  const picked = await pickRoadmap(userId);
  if (!picked) return null;

  const roadmap = await getDatabase().roadmap.findUniqueOrThrow({
    where: { id: picked.roadmapId },
    select: {
      id: true,
      status: true,
      title: true,
      summary: true,
      failureReason: true,
      createdAt: true,
      plan: true,
      items: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          phase: true,
          order: true,
          status: true,
          optional: true,
          why: true,
          estHours: true,
          focus: true,
          dependsOn: true,
          tasks: {
            orderBy: { order: "asc" },
            select: { ...taskSelect, completedAt: true },
          },
          libraryModule: {
            select: {
              id: true,
              title: true,
              summary: true,
              level: true,
              units: { select: { title: true } },
            },
          },
        },
      },
    },
  });

  const plan = readPlan(roadmap.plan);
  const titleOfItem = new Map(roadmap.items.map((item) => [item.id, item.libraryModule.title]));
  const finishedIds = new Set(roadmap.items
    .filter((item) => item.status === "COMPLETED" || item.status === "SKIPPED")
    .map((item) => item.id));

  const items: RoadmapItemView[] = roadmap.items.map((item) => {
    const focus = readFocus(item.focus);
    const unitTitles = new Set(item.libraryModule.units.map((unit) => unit.title.trim().toLowerCase()));
    return {
      id: item.id,
      phase: item.phase,
      order: item.order,
      status: item.status,
      optional: item.optional,
      why: item.why,
      estHours: item.estHours,
      tasks: item.tasks.map((task) => ({ ...summarise(task), completedAt: task.completedAt })),
      // Only what the item's tasks really leave out: its own units, matched by title as createItemTasks does.
      skip: focus.skip.filter((title) => unitTitles.has(title.trim().toLowerCase())),
      emphasise: focus.emphasise,
      dependsOn: item.dependsOn.flatMap((id) => titleOfItem.get(id) ?? []),
      waitingOn: item.dependsOn.filter((id) => !finishedIds.has(id)).flatMap((id) => titleOfItem.get(id) ?? []),
      module: {
        id: item.libraryModule.id,
        title: item.libraryModule.title,
        summary: item.libraryModule.summary,
        level: item.libraryModule.level,
      },
    };
  });

  // Phases come from the plan; an item in a phase the plan doesn't name (added
  // later by adaptation) still gets a group.
  const indexes = new Set([...(plan?.phases.map((phase) => phase.index) ?? []), ...items.map((item) => item.phase)]);
  const phases = [...indexes]
    .sort((a, b) => a - b)
    .map((index) => {
      const named = plan?.phases.find((phase) => phase.index === index);
      return {
        index,
        title: named?.title ?? `Phase ${index + 1}`,
        summary: named?.summary ?? "",
        items: items.filter((item) => item.phase === index),
      };
    });

  return {
    id: roadmap.id,
    status: roadmap.status,
    title: roadmap.title,
    summary: roadmap.summary,
    failureReason: picked.rebuildFailure ?? roadmap.failureReason,
    createdAt: roadmap.createdAt,
    goal: picked.goal,
    plan,
    phases,
    rebuilding: picked.rebuilding,
    canRebuild: roadmap.status === "ACTIVE" && !picked.rebuilding,
  };
}

/** For the dashboard stone: the active goal's current roadmap, briefly. */
export async function loadRoadmapSummary(userId: string): Promise<{
  id: string;
  status: RoadmapView["status"];
  title: string;
  itemCount: number;
  firstItems: string[];
  /** 0–1: roadmap progress, blended with interview scores once there are reports (docs/PHASE_8_PLAN.md § 1). */
  readiness: number;
  /** True when interview reports count towards readiness. */
  readinessFromInterviews: boolean;
  /** Title of the phase the next unfinished item is in. */
  currentPhase: string | null;
} | null> {
  const picked = await pickRoadmap(userId);
  if (!picked) return null;

  const roadmap = await getDatabase().roadmap.findUniqueOrThrow({
    where: { id: picked.roadmapId },
    select: {
      id: true,
      status: true,
      title: true,
      progress: true,
      plan: true,
      goal: { select: { id: true, readiness: true } },
      _count: { select: { items: true } },
      items: {
        where: { status: { notIn: ["COMPLETED", "SKIPPED"] } },
        orderBy: { order: "asc" },
        take: 3,
        select: { phase: true, libraryModule: { select: { title: true } } },
      },
    },
  });
  const nextPhase = roadmap.items[0]?.phase;
  const plan = readPlan(roadmap.plan);
  const reports = await getDatabase().feedbackReport.count({
    where: { status: "DONE", overallScore: { not: null }, session: { goalId: roadmap.goal.id } },
  });
  const progress = roadmap.status === "COMPLETED" ? 1 : roadmap.progress;
  return {
    id: roadmap.id,
    status: roadmap.status,
    title: roadmap.title,
    itemCount: roadmap._count.items,
    firstItems: roadmap.items.map((item) => item.libraryModule.title),
    readiness: reports ? roadmap.goal.readiness : progress,
    readinessFromInterviews: reports > 0,
    currentPhase: nextPhase === undefined
      ? null
      : plan?.phases.find((phase) => phase.index === nextPhase)?.title ?? `Phase ${nextPhase + 1}`,
  };
}
