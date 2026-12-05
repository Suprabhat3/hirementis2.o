import "server-only";

import type { z } from "zod";

import type { UnitType } from "@/generated/prisma/enums";
import { runStructured } from "@/lib/ai";
import { libraryUnitPrompts } from "@/lib/ai/prompts/library-unit";
import { libraryVerifyPrompt } from "@/lib/ai/prompts/library-verify";
import {
  flashcardsContentSchema,
  lessonContentSchema,
  quizContentSchema,
  quizVerdictSchema,
  type LessonContent,
  type QuizContent,
  type UnitContent,
} from "@/lib/ai/schemas/library";
import type { ModuleOutline } from "@/lib/ai/schemas/roadmap";
import { getDatabase } from "@/lib/db";

/*
 * Writing a library module's shared units (IMPLEMENTATION_PLAN.md § 5.5).
 * Units start as OUTLINE rows from the module's outline and are written the
 * first time anyone needs them. Everything here is shared by every learner,
 * so the prompts get only the module's own spec, never user or profile data.
 */

/** How deep to walk up the tree for the "where this sits" context. */
const MAX_PARENT_DEPTH = 5;

/** The ids of a module's units still waiting to be written, in order. */
export async function listOutlineUnitIds(moduleId: string): Promise<string[]> {
  const units = await getDatabase().libraryUnit.findMany({
    where: { moduleId, status: "OUTLINE" },
    orderBy: { order: "asc" },
    select: { id: true },
  });
  return units.map((unit) => unit.id);
}

/**
 * Write one OUTLINE unit and save it as READY. Returns false when the unit
 * was already written (by an earlier attempt or another run).
 */
export async function writeUnit(unitId: string): Promise<boolean> {
  const db = getDatabase();
  const unit = await db.libraryUnit.findUnique({
    where: { id: unitId },
    select: {
      id: true,
      type: true,
      title: true,
      status: true,
      module: {
        select: {
          title: true,
          summary: true,
          level: true,
          outline: true,
          parentId: true,
          units: { orderBy: { order: "asc" }, select: { id: true, type: true, title: true } },
        },
      },
    },
  });
  if (!unit || unit.status !== "OUTLINE") return false;

  const outline = unit.module.outline as Partial<ModuleOutline> | null;
  const spec = [
    `Module: ${unit.module.title}`,
    `Level: ${unit.module.level}`,
    `Summary: ${unit.module.summary}`,
    `Sits under: ${(await parentPath(unit.module.parentId)).join(" → ") || "(top level)"}`,
    `Topics:\n${bullets(outline?.topics)}`,
    `Outcomes:\n${bullets(outline?.outcomes)}`,
    `Units in this module:\n${bullets(unit.module.units.map((u) => `${u.type}: ${u.title}${u.id === unit.id ? "  ← write this one" : ""}`))}`,
    `Write the ${unit.type} unit titled "${unit.title}".`,
  ].join("\n\n");

  const written = await writeContent(unit.type, spec);
  if (!written) {
    // Still failing its checks after a rewrite. Retrying costs more AI calls
    // and rarely helps, and an OUTLINE unit would keep every item that uses
    // this module from getting tasks. So the unit is set aside as RETIRED
    // (there's no separate "failed" status): the module goes on without it.
    await db.libraryUnit.updateMany({ where: { id: unit.id, status: "OUTLINE" }, data: { status: "RETIRED" } });
    console.error(`[library] Unit ${unit.id} ("${unit.title}") failed its checks twice and was set aside.`);
    return false;
  }
  const { content, promptVersion } = written;

  // Conditional, so a second run that wrote the same unit doesn't overwrite the first.
  const saved = await db.libraryUnit.updateMany({
    where: { id: unit.id, status: "OUTLINE" },
    data: { status: "READY", content, promptVer: promptVersion },
  });
  return saved.count > 0;
}

/**
 * Mark the module READY once none of its units are still OUTLINE. Returns
 * whether every unit is written (true also when it was already READY).
 */
export async function markModuleReadyIfWritten(moduleId: string): Promise<boolean> {
  const db = getDatabase();
  const left = await db.libraryUnit.count({ where: { moduleId, status: "OUTLINE" } });
  if (left > 0) return false;
  await db.libraryModule.updateMany({ where: { id: moduleId, status: "OUTLINE" }, data: { status: "READY" } });
  return true;
}

/**
 * Write every OUTLINE unit of a library module (library.unit, then
 * library.verify for quizzes) and mark it READY. Idempotent: units already
 * READY are left alone, and a conditional update keeps two runs from both
 * saving. Shared content: no user data goes into these prompts.
 */
export async function writeModuleUnits(moduleId: string): Promise<{ written: number }> {
  let written = 0;
  for (const unitId of await listOutlineUnitIds(moduleId)) {
    if (await writeUnit(unitId)) written += 1;
  }
  await markModuleReadyIfWritten(moduleId);
  return { written };
}

// ---------- writing by type ----------

/** The unit's content, or null when it still failed its checks after one rewrite. */
async function writeContent(type: UnitType, spec: string): Promise<{ content: UnitContent; promptVersion: string } | null> {
  switch (type) {
    case "LESSON":
      return writeLesson(spec);
    case "QUIZ":
      return writeQuiz(spec);
    case "FLASHCARDS": {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const input = attempt === 0 ? spec : withNotes(spec, ["The flashcard deck must contain at least one card."]);
        const { data, promptVersion } = await generate("FLASHCARDS", flashcardsContentSchema, input);
        if (data.cards.length) return { content: { type, ...data }, promptVersion };
      }
      return null;
    }
  }
}

/**
 * Every lesson must cite primary sources; one rewrite is allowed. If the
 * rewrite still has a bad source but also good ones, the bad ones are
 * dropped. With no valid source at all it fails (null).
 */
async function writeLesson(spec: string) {
  let notes: string[] = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { data, promptVersion } = await generate("LESSON", lessonContentSchema, withNotes(spec, notes));
    notes = sourceProblems(data);
    const sources = data.sources.filter((source) => isHttpsUrl(source.url));
    const lastTry = attempt === 1;
    if (notes.length === 0 || (lastTry && sources.length > 0)) {
      return { content: { type: "LESSON" as const, ...data, sources }, promptVersion };
    }
  }
  console.error(`[library] library.unit: lesson sources still invalid after a rewrite (${notes.join("; ")}).`);
  return null;
}

/**
 * A quiz is checked by library.verify before it can be READY. If the check
 * finds problems, the quiz is rewritten once with them; if it still fails,
 * it's null and the unit is set aside: a wrong answer key is worse than no quiz.
 */
async function writeQuiz(spec: string) {
  let notes: string[] = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { data, promptVersion } = await generate("QUIZ", quizContentSchema, withNotes(spec, notes));
    notes = [...answerKeyProblems(data), ...(await verifyQuiz(spec, data))];
    if (notes.length === 0) return { content: { type: "QUIZ" as const, ...data }, promptVersion };
  }
  console.error(`[library] library.verify: quiz still has problems after a rewrite (${notes.join("; ")}).`);
  return null;
}

function generate<Schema extends z.ZodType>(
  type: UnitType,
  schema: Schema,
  input: string,
) {
  return runStructured({
    feature: "library.unit",
    prompt: libraryUnitPrompts[type],
    input,
    schema,
    schemaName: `${type.toLowerCase()}_unit`,
    userId: null,
  });
}

async function verifyQuiz(spec: string, quiz: QuizContent): Promise<string[]> {
  const { data } = await runStructured({
    feature: "library.verify",
    prompt: libraryVerifyPrompt,
    input: `${spec}\n\nQuiz to check:\n${JSON.stringify(quiz, null, 2)}`,
    schema: quizVerdictSchema,
    schemaName: "quiz_verdict",
    userId: null,
  });
  if (data.ok && data.problems.length === 0) return [];
  // A "not ok" verdict with no listed problems still needs a rewrite.
  if (data.problems.length === 0) return ["The reviewer rejected the quiz without details; check every answer."];
  return data.problems.map((p) => `${p.questionId}: ${p.problem} Fix: ${p.fix}`);
}

/** Cheap local checks the reviewer shouldn't have to catch. */
function answerKeyProblems(quiz: QuizContent): string[] {
  const problems: string[] = [];
  if (quiz.questions.length === 0) problems.push("The quiz has no questions.");
  if (new Set(quiz.questions.map((question) => question.id)).size !== quiz.questions.length) {
    problems.push("Use a unique id for each question.");
  }
  for (const q of quiz.questions) {
    if (new Set(q.choices.map((choice) => choice.id)).size !== q.choices.length) {
      problems.push(`${q.id}: use a unique id for each choice.`);
    }
    if (!q.choices.some((c) => c.id === q.answerId)) {
      problems.push(`${q.id}: answerId "${q.answerId}" is not one of its choice ids.`);
    }
  }
  return problems;
}

function sourceProblems(lesson: LessonContent): string[] {
  if (lesson.sources.length === 0) return ["The lesson has no sources. Cite at least one official documentation page."];
  return lesson.sources
    .filter((source) => !isHttpsUrl(source.url))
    .map((source) => `Source "${source.title}" has no valid https URL (${source.url}).`);
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

// ---------- spec helpers ----------

async function parentPath(parentId: string | null): Promise<string[]> {
  const titles: string[] = [];
  let id = parentId;
  while (id && titles.length < MAX_PARENT_DEPTH) {
    const parent = await getDatabase().libraryModule.findUnique({ where: { id }, select: { title: true, parentId: true } });
    if (!parent) break;
    titles.unshift(parent.title);
    id = parent.parentId;
  }
  return titles;
}

function bullets(lines: string[] | undefined) {
  return lines?.length ? lines.map((line) => `- ${line}`).join("\n") : "- (none listed)";
}

function withNotes(spec: string, notes: string[]) {
  return notes.length ? `${spec}\n\nReviewer notes on your previous draft (fix all of them):\n${bullets(notes)}` : spec;
}
