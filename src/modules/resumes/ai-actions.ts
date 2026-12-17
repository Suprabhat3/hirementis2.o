"use server";

import { revalidatePath } from "next/cache";

import { inngest } from "@/inngest/client";
import { jdSubmitted } from "@/inngest/events";
import { AiOutputError, runStructured } from "@/lib/ai";
import { resumeAtsPrompt } from "@/lib/ai/prompts/resume-ats";
import { resumeImprovePrompt } from "@/lib/ai/prompts/resume-improve";
import { resumeTailorPrompt } from "@/lib/ai/prompts/resume-tailor";
import { resumeWritePrompt } from "@/lib/ai/prompts/resume-write";
import type { ParsedJob } from "@/lib/ai/schemas/job";
import {
  atsContentReviewSchema,
  improvedBulletsSchema,
  rawChangeSetSchema,
  type AtsContentReview,
} from "@/lib/ai/schemas/resume";
import { getDatabase } from "@/lib/db";
import { warnOnce } from "@/lib/warn-once";
import { DAILY_LIMITS } from "@/modules/credits/plans";
import { JOB_QUEUE_FAILED } from "@/modules/jobs/config";
import { jobLabel, jobSection, normaliseSkillName, readParsedJob } from "@/modules/jobs/read";
import { jobGoalSchema } from "@/modules/jobs/schemas";
import { requireUserId } from "@/modules/onboarding/queries";

import { createWithLimit } from "./create";
import { hasRoom, runMetered, RejectedAnswerError, type Meter } from "./ai-limits";
import { bulletsForReview, composeReport, ruleChecks, textHasSkill } from "./ats";
import { flagNewNumbers, normaliseChangeSet, scopeContent, type ChangeContext, type NormalisedChangeSet } from "./changes";
import { AI_TIMEOUT_MS, RESUME_LIMITS, RESUME_MESSAGES } from "./config";
import {
  TEXT_LIMITS,
  contentTexts,
  itemLabel,
  placeholdersIn,
  readContent,
  readDesign,
  readTemplateKey,
  resumeContentSchema,
  withFreshIds,
  type ResumeContent,
} from "./content";
import { displayUrl } from "./from-profile";
import { loadProfileFacts } from "./queries";
import { extractPdfText, renderResumePdf } from "./pdf/server";
import { loadCompletedProject } from "./suggestions";
import type {
  AiActionError,
  AiReview,
  AtsReport,
  EnhanceRequest,
  EnhanceScope,
  ReviewChange,
  TailorKeyword,
  TailorSource,
  UsageCount,
} from "./types";
import { lockResume, type VersionSnapshot } from "./versions";

/*
 * The resume builder's AI actions (docs/RESUME_BUILDER_PLAN.md § 5–8). They
 * run in the request because the user is waiting for the result. Nothing the
 * AI writes is saved here: results go back to the editor for review, and only
 * the changes the user keeps are saved (through saveResume).
 *
 * Every action checks the resume is the user's, runs within the daily limits
 * (ai-limits.ts) and never holds a transaction open during an AI call.
 */

const DAY_MS = 86_400_000;
const ANSWER_CHARS = 500;
const ATS_TEXT_CHARS = 12_000;

/** JSON for the prompt, with "<" escaped so text can't close the <user_document> fence. */
const toInput = (value: unknown) => JSON.stringify(value).replaceAll("<", "\\u003c");

const today = () => new Date().toISOString().slice(0, 10);

const notFound: AiActionError = { ok: false, error: RESUME_MESSAGES.notFound };

// ---------- Loading ----------

/** The resume as stored, with what it's aimed at, scoped to the user. */
async function loadResumeContext(userId: string, resumeId: string) {
  const db = getDatabase();
  const resume = await db.resume.findFirst({
    where: { id: resumeId, userId },
    select: {
      id: true,
      title: true,
      templateKey: true,
      design: true,
      content: true,
      goalId: true,
      updatedAt: true,
      jobDescription: { select: { id: true, parsed: true, status: true } },
      goal: { select: { targetRole: true, jobDescription: { select: { parsed: true } } } },
    },
  });
  const content = resume ? readContent(resume.content) : null;
  if (!resume || !content) return null;
  // A resume made for a goal keeps aiming at it; otherwise the active goal.
  const goal = resume.goal ?? (await db.goal.findFirst({
    where: { userId, isActive: true },
    select: { targetRole: true, jobDescription: { select: { parsed: true } } },
  }));
  const tailoredJob = resume.jobDescription ? readParsedJob(resume.jobDescription.parsed) : null;
  const goalJob = goal?.jobDescription ? readParsedJob(goal.jobDescription.parsed) : null;
  return {
    ...resume,
    snapshot: { templateKey: readTemplateKey(resume.templateKey), design: readDesign(resume.design), content } satisfies VersionSnapshot,
    target: tailoredJob
      ? jobSection(tailoredJob)
      : goalJob
        ? jobSection(goalJob)
        : goal
          ? `## Target role\n${goal.targetRole}`
          : null,
  };
}

/** The profile as facts for a prompt, without the email (the AI never needs it). */
async function profileForPrompt(userId: string) {
  const facts: Partial<Awaited<ReturnType<typeof loadProfileFacts>>> = await loadProfileFacts(userId);
  delete facts.email;
  return facts;
}

async function ownedJob(userId: string, jobDescriptionId: string) {
  const job = await getDatabase().jobDescription.findFirst({
    where: { id: jobDescriptionId, userId },
    select: { id: true, status: true, error: true, parsed: true },
  });
  if (!job) return null;
  const parsed = job.status === "DONE" ? readParsedJob(job.parsed) : null;
  return { ...job, parsed };
}

function scopeExists(content: ResumeContent, scope: EnhanceScope) {
  if (scope.kind === "resume" || scope.kind === "summary") return true;
  const section = content.sections.find((entry) => entry.id === scope.sectionId);
  if (!section) return false;
  if (scope.kind === "section") return true;
  return section.kind !== "skills" && section.items.some((item) => item.id === scope.itemId);
}

function scopeTitle(content: ResumeContent, scope: EnhanceScope) {
  if (scope.kind === "resume") return "Whole resume";
  if (scope.kind === "summary") return "Summary";
  const section = content.sections.find((entry) => entry.id === scope.sectionId);
  if (!section) return "Resume";
  if (scope.kind === "section" || section.kind === "skills") return section.title;
  const item = section.items.find((entry) => entry.id === scope.itemId);
  return item ? `${section.title} › ${itemLabel(item)}` : section.title;
}

// ---------- Running a change set ----------

/**
 * Ask for a change set and check it. One retry when the answer is unusable
 * (cut off, invalid, or with as many invalid changes as valid ones); a few
 * stray changes are simply dropped. Each rejected attempt is marked so it
 * doesn't count against the limit.
 */
async function runChangeSet(
  meter: Meter,
  options: {
    userId: string;
    feature: "resume.write" | "resume.tailor";
    prompt: { version: string; instructions: string };
    document: unknown;
    context: ChangeContext;
    timeoutMs: number;
    maxOutputTokens: number;
  },
): Promise<NormalisedChangeSet> {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const last = attempt === 2;
    let result: NormalisedChangeSet;
    try {
      const { data } = await runStructured({
        feature: options.feature,
        prompt: options.prompt,
        input: toInput(options.document),
        schema: rawChangeSetSchema,
        schemaName: "resume_change_set",
        userId: options.userId,
        maxOutputTokens: options.maxOutputTokens,
        timeoutMs: options.timeoutMs,
        usageDb: meter.usageDb,
      });
      result = normaliseChangeSet(data, options.context);
    } catch (error) {
      if (!(error instanceof AiOutputError) || last) throw error instanceof AiOutputError ? new RejectedAnswerError() : error;
      meter.rejectSoFar();
      continue;
    }
    const empty = !result.changes.length && !result.questions.length && !result.note;
    const mostlyInvalid = result.invalid > 0 && result.invalid >= result.changes.length;
    if (!empty && !(mostlyInvalid && !last)) return result;
    if (last) throw new RejectedAnswerError();
    meter.rejectSoFar();
  }
  throw new RejectedAnswerError();
}

function toReview(set: NormalisedChangeSet, title: string, rerun: EnhanceRequest | null, keywords: TailorKeyword[] | null = null): AiReview {
  return { title, changes: set.changes, questions: set.questions, note: set.note, keywords, rerun };
}

const parseContent = (content: unknown) => resumeContentSchema.safeParse(content);

// ---------- Enhance with AI ----------

/**
 * "Enhance with AI" on the whole resume, the summary, a section or an entry
 * (§ 4.3). `content` is the editor's current content, saved or not.
 */
export async function enhanceResume(
  request: EnhanceRequest,
  content: ResumeContent,
): Promise<{ ok: true; review: AiReview; usage: UsageCount } | AiActionError> {
  const userId = await requireUserId();
  const parsed = parseContent(content);
  if (!parsed.success) return { ok: false, error: "Some of your resume couldn’t be read. Check the highlighted fields and try again." };
  const current = parsed.data;
  const prompt = typeof request.prompt === "string" ? request.prompt.trim() : "";
  if (prompt.length > RESUME_LIMITS.promptChars) return { ok: false, error: `Keep your request under ${RESUME_LIMITS.promptChars.toLocaleString("en-US")} characters.` };
  const answers = (Array.isArray(request.answers) ? request.answers : [])
    .slice(0, 3)
    .map((entry) => ({ question: String(entry.question ?? "").slice(0, 200), answer: String(entry.answer ?? "").trim().slice(0, ANSWER_CHARS) }))
    .filter((entry) => entry.answer);
  if (!scopeExists(current, request.scope)) return { ok: false, error: "That part of the resume isn’t there any more. Try again." };

  const context = await loadResumeContext(userId, request.resumeId);
  if (!context) return notFound;

  const scope = request.scope;
  const scoped = scopeContent(current, scope);
  const profile = scope.kind === "resume" ? await profileForPrompt(userId) : null;
  const userText = prompt || "Improve the writing. Keep every fact.";
  const document = {
    request: userText,
    answers,
    scope: scope.kind,
    content: scoped,
    profile,
    target: context.target,
    today: today(),
  };
  const sources = [userText, ...answers.map((entry) => entry.answer), toInput(scoped), profile ? toInput(profile) : ""];

  const result = await runMetered(userId, "resumeWrites", "resume.write", (meter) =>
    runChangeSet(meter, {
      userId,
      feature: "resume.write",
      prompt: resumeWritePrompt,
      document,
      context: { content: current, scope, sources, origin: { from: "ai", ref: null } },
      timeoutMs: AI_TIMEOUT_MS.write,
      maxOutputTokens: scope.kind === "resume" ? 12_000 : 5_000,
    }),
  );
  if (!result.ok) return result;
  const rerun: EnhanceRequest = { resumeId: request.resumeId, scope, prompt, answers: [] };
  return { ok: true, review: toReview(result.value, scopeTitle(current, scope), rerun), usage: result.usage };
}

// ---------- Improve one bullet ----------

/** One-click "Improve" on a bullet: three alternatives to pick from (§ 5). */
export async function improveBullet(
  input: { resumeId: string; sectionId: string; itemId: string; bulletId: string },
  content: ResumeContent,
): Promise<{ ok: true; options: { text: string; checkNumbers: string[]; placeholders: string[] }[]; usage: UsageCount } | AiActionError> {
  const userId = await requireUserId();
  const parsed = parseContent(content);
  if (!parsed.success) return { ok: false, error: "Some of your resume couldn’t be read. Check the highlighted fields and try again." };
  const section = parsed.data.sections.find((entry) => entry.id === input.sectionId);
  const item = section && section.kind !== "skills" ? section.items.find((entry) => entry.id === input.itemId) : undefined;
  const bullet = item && "bullets" in item ? item.bullets.find((entry) => entry.id === input.bulletId) : undefined;
  if (!section || !item || !bullet) return { ok: false, error: "That bullet isn’t there any more." };
  if (!bullet.text.trim()) return { ok: false, error: "Write the bullet first, even roughly, then improve it." };

  const context = await loadResumeContext(userId, input.resumeId);
  if (!context) return notFound;

  const document = {
    bullet: bullet.text,
    entry: { section: section.title, ...item, origin: undefined, id: undefined },
    target: context.target,
    today: today(),
  };
  const sources = [toInput(item)];

  const result = await runMetered(userId, "resumeWrites", "resume.improve", async (meter) => {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const { data } = await runStructured({
          feature: "resume.improve",
          prompt: resumeImprovePrompt,
          input: toInput(document),
          schema: improvedBulletsSchema,
          schemaName: "improved_bullets",
          userId,
          maxOutputTokens: 1_500,
          timeoutMs: AI_TIMEOUT_MS.improve,
          usageDb: meter.usageDb,
        });
        const seen = new Set([bullet.text.trim().toLowerCase()]);
        const options = data.options
          .map((option) => option.text.replace(/\s+/g, " ").trim().replace(/^[•\-*]\s*/, ""))
          .filter((text) => text && text.length <= TEXT_LIMITS.bullet && !seen.has(text.toLowerCase()) && seen.add(text.toLowerCase()))
          .slice(0, 3)
          .map((text) => ({ text, checkNumbers: flagNewNumbers(text, sources), placeholders: placeholdersIn(text) }));
        if (options.length) return options;
      } catch (error) {
        if (!(error instanceof AiOutputError)) throw error;
      }
      if (attempt === 2) throw new RejectedAnswerError();
      meter.rejectSoFar();
    }
    throw new RejectedAnswerError();
  });
  if (!result.ok) return result;
  return { ok: true, options: result.value, usage: result.usage };
}

// ---------- Add a roadmap project ----------

/** "Add to resume" on a completed roadmap project (§ 4.5): one new Projects entry, written from the user's own work. */
export async function addProjectFromTask(
  input: { resumeId: string; taskId: string },
  content: ResumeContent,
): Promise<{ ok: true; review: AiReview; usage: UsageCount } | AiActionError> {
  const userId = await requireUserId();
  const parsed = parseContent(content);
  if (!parsed.success) return { ok: false, error: "Some of your resume couldn’t be read. Check the highlighted fields and try again." };
  const current = parsed.data;
  const alreadyThere = current.sections.some(
    (section) => section.kind !== "skills" && section.items.some((item) => item.origin.from === "task" && item.origin.ref === input.taskId),
  );
  if (alreadyThere) return { ok: false, error: "This project is already on your resume." };

  const [context, project] = await Promise.all([loadResumeContext(userId, input.resumeId), loadCompletedProject(userId, input.taskId)]);
  if (!context) return notFound;
  if (!project) return { ok: false, error: "That project isn’t available. It needs a passed review first." };

  const projectsSection = current.sections.find((section) => section.kind === "projects");
  const submission = project.answer.slice(0, 6_000);
  const document = {
    request: projectsSection
      ? `Add this completed project to the resume as ONE new entry in the section with id "${projectsSection.id}" (op add_entry). Write 2 to 4 bullets from what the user actually did, as described in their write-up and the review's strengths. Use the link as the entry's url when there is one. Don't change anything else.`
      : `The resume has no Projects section. Add one (op add_section, sectionKind "projects") holding this completed project as its only entry. Write 2 to 4 bullets from what the user actually did, as described in their write-up and the review's strengths. Use the link as the entry's url when there is one. Don't change anything else.`,
    answers: [],
    scope: "projects",
    content: projectsSection ?? null,
    project: {
      title: project.brief.title,
      brief: project.brief.brief,
      steps: project.brief.steps,
      checklist: project.brief.checklist,
      userWriteUp: submission,
      link: project.link,
      reviewStrengths: project.strengths,
    },
    target: context.target,
    today: today(),
  };
  const sources = [submission, project.brief.brief, ...project.brief.steps, ...project.brief.checklist, ...project.strengths, project.link ?? ""];
  const changeContext: ChangeContext = {
    content: current,
    scope: { kind: "resume" },
    sources,
    origin: { from: "task", ref: project.taskId },
    allowedOps: ["add_entry", "add_section"],
    allowedSectionKinds: ["projects"],
  };

  const result = await runMetered(userId, "resumeWrites", "resume.write", async (meter) => {
    const set = await runChangeSet(meter, {
      userId,
      feature: "resume.write",
      prompt: resumeWritePrompt,
      document,
      context: changeContext,
      timeoutMs: AI_TIMEOUT_MS.write,
      maxOutputTokens: 3_000,
    });
    // Only one new project entry, in a projects section.
    const change = set.changes.find((entry) => {
      if (entry.op.kind === "addSection") return entry.op.section.kind === "projects";
      if (entry.op.kind !== "addItem") return false;
      const sectionId = entry.op.sectionId;
      return current.sections.some((section) => section.id === sectionId && section.kind === "projects");
    });
    if (!change) throw new RejectedAnswerError();
    return { ...set, changes: [withProjectLink(change, project.link)] };
  });
  if (!result.ok) return result;
  return { ok: true, review: toReview(result.value, `Project: ${project.brief.title}`, null), usage: result.usage };
}

/** The submitted link goes on the entry when the AI left it out. */
function withProjectLink(change: ReviewChange, link: string | null): ReviewChange {
  if (!link) return change;
  const op = change.op;
  const item = op.kind === "addItem" ? op.item : op.kind === "addSection" && op.section.kind === "projects" ? op.section.items[0] : null;
  if (item && "techStack" in item && !item.url) item.url = displayUrl(link);
  return change;
}

// ---------- Tailoring ----------

/**
 * Step 1 of "Tailor" (§ 8): pick the job. A pasted post is saved as a job
 * description with no goal and read by `jd/submitted`, like a job goal. The
 * dialog then waits with tailorJobStatus.
 */
export async function submitTailorJob(
  resumeId: string,
  source: TailorSource,
): Promise<{ ok: true; jobDescriptionId: string; ready: boolean } | AiActionError> {
  const userId = await requireUserId();
  const db = getDatabase();
  const owned = await db.resume.count({ where: { id: resumeId, userId } });
  if (!owned) return notFound;
  if (!(await hasRoom(userId, "resumeTailors"))) return { ok: false, error: RESUME_MESSAGES.tailorsUsed };

  if (source.kind === "goal" || source.kind === "saved") {
    let jobId: string | null | undefined;
    if (source.kind === "goal") {
      const goal = await db.goal.findFirst({ where: { userId, isActive: true }, select: { jobDescriptionId: true } });
      jobId = goal?.jobDescriptionId;
      if (!jobId) return { ok: false, error: "Your goal doesn’t have a job description. Paste one instead." };
    } else {
      jobId = source.jobDescriptionId;
    }
    const job = await ownedJob(userId, jobId);
    if (!job) return { ok: false, error: "That job description isn’t available any more." };
    if (job.status === "FAILED") return { ok: false, error: job.error ?? "That job description couldn’t be read. Paste it again." };
    return { ok: true, jobDescriptionId: job.id, ready: Boolean(job.parsed) };
  }

  const text = jobGoalSchema.shape.rawText.safeParse(typeof source.text === "string" ? source.text : "");
  if (!text.success) return { ok: false, error: text.error.issues[0]?.message ?? "Paste the whole job description." };

  const created = await db.$transaction(async (tx) => {
    // The same lock and daily count saveJobGoal uses.
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const read = await tx.jobDescription.count({ where: { userId, createdAt: { gte: new Date(Date.now() - DAY_MS) } } });
    if (read >= DAILY_LIMITS.jobParses) return null;
    return tx.jobDescription.create({ data: { userId, rawText: text.data }, select: { id: true } });
  });
  if (!created) return { ok: false, error: `You’ve added ${DAILY_LIMITS.jobParses} job descriptions today. Pick a saved one, or try again tomorrow.` };

  try {
    await inngest.send(jdSubmitted.create({ jobDescriptionId: created.id, userId }));
  } catch (error) {
    warnOnce(
      "inngest-send",
      "[inngest] Could not queue a background job. Locally, start the Inngest dev server with `pnpm dev:inngest`. In production, set INNGEST_EVENT_KEY.",
    );
    console.error("[resumes] Could not queue reading a job description.", error instanceof Error ? error.name : typeof error);
    await db.jobDescription.update({ where: { id: created.id }, data: { status: "FAILED", error: JOB_QUEUE_FAILED } });
    return { ok: false, error: JOB_QUEUE_FAILED };
  }
  return { ok: true, jobDescriptionId: created.id, ready: false };
}

/** Whether a job description has been read yet, for the Tailor dialog's wait. */
export async function tailorJobStatus(
  jobDescriptionId: string,
): Promise<{ status: "PENDING" | "PROCESSING" | "DONE" | "FAILED"; error: string | null; label: string | null }> {
  const userId = await requireUserId();
  const job = await ownedJob(userId, jobDescriptionId);
  if (!job) return { status: "FAILED", error: "That job description isn’t available any more.", label: null };
  if (job.status === "DONE" && !job.parsed) return { status: "FAILED", error: "That job description couldn’t be read. Paste it again.", label: null };
  return { status: job.status, error: job.error, label: job.parsed ? jobLabel(job.parsed) : null };
}

/** Each of the job's skills: on the resume already, added by the proposed changes, or missing. */
function tailorKeywords(job: ParsedJob, content: ResumeContent, changes: ReviewChange[]): TailorKeyword[] {
  const squash = (texts: string[]) => ` ${texts.map(normaliseSkillName).join(" ")} `;
  const before = squash(contentTexts(content));
  const after = squash(changes.map((change) => change.after ?? ""));
  return job.skills.map((skill) => ({
    skill: skill.name,
    importance: skill.importance,
    status: textHasSkill(before, skill.name) ? "on-resume" : textHasSkill(after, skill.name) ? "added" : "missing",
  }));
}

/**
 * Step 2 of "Tailor" (§ 8): a new resume for the job, from the source's
 * stored content, with resume.tailor's changes for review. The copy is made
 * only after the AI answers, so a failure leaves nothing behind.
 */
export async function tailorResume(
  input: { resumeId: string; jobDescriptionId: string },
): Promise<{ ok: true; resumeId: string; review: AiReview; usage: UsageCount } | AiActionError> {
  const userId = await requireUserId();
  const db = getDatabase();
  const [context, job] = await Promise.all([loadResumeContext(userId, input.resumeId), ownedJob(userId, input.jobDescriptionId)]);
  if (!context) return notFound;
  if (!job?.parsed) return { ok: false, error: "That job description isn’t ready yet. Wait for it to be read, then try again." };
  const parsedJob = job.parsed;
  if ((await db.resume.count({ where: { userId } })) >= RESUME_LIMITS.resumes) return { ok: false, error: RESUME_MESSAGES.limitReached };

  const label = jobLabel(parsedJob);
  const copy = withFreshIds(context.snapshot.content);
  const profile = await profileForPrompt(userId);
  const document = {
    content: copy,
    profile,
    job: jobSection(parsedJob).replace("(this is the goal)", "(tailor the resume to this)"),
    today: today(),
  };
  const sources = [toInput(copy), toInput(profile)];

  const result = await runMetered(userId, "resumeTailors", "resume.tailor", async (meter) => {
    const set = await runChangeSet(meter, {
      userId,
      feature: "resume.tailor",
      prompt: resumeTailorPrompt,
      document,
      context: { content: copy, scope: { kind: "resume" }, sources, origin: { from: "ai", ref: null } },
      timeoutMs: AI_TIMEOUT_MS.tailor,
      maxOutputTokens: 14_000,
    });
    const created = await createWithLimit(userId, async () => ({
      title: `${context.title} for ${label}`.slice(0, RESUME_LIMITS.titleChars),
      templateKey: context.snapshot.templateKey,
      design: context.snapshot.design,
      content: copy,
      goalId: context.goalId,
      jobDescriptionId: job.id,
      tailoredFromId: context.id,
      profileSyncedAt: new Date(),
    }));
    // Nothing was made, so the use isn't counted.
    if (created === "limit") throw new RejectedAnswerError(RESUME_MESSAGES.limitReached);
    if (!created) throw new RejectedAnswerError(RESUME_MESSAGES.notFound);
    return { set, resumeId: created };
  });
  if (!result.ok) return result;
  revalidatePath("/resumes");
  const { set, resumeId } = result.value;
  return {
    ok: true,
    resumeId,
    review: toReview(set, `Tailored for ${label}`, null, tailorKeywords(parsedJob, copy, set.changes)),
    usage: result.usage,
  };
}

// ---------- ATS check ----------

type AtsOutcome = { report: AtsReport; updatedAt: string } | { conflict: true } | { gone: true };

/**
 * The ATS check (§ 7) on the STORED resume: the editor saves first. Renders
 * the PDF, reads it back the way ATS software does, scores the rules in code
 * and the writing with resume.ats, and stores the report on the resume.
 */
export async function checkAts(
  input: { resumeId: string; jobDescriptionId: string | null },
  baseUpdatedAt: string,
): Promise<{ ok: true; report: AtsReport; updatedAt: string; usage: UsageCount } | AiActionError | { ok: false; conflict: true; error: string }> {
  const userId = await requireUserId();
  const context = await loadResumeContext(userId, input.resumeId);
  if (!context) return notFound;
  if (context.updatedAt.toISOString() !== baseUpdatedAt) return { ok: false, conflict: true, error: RESUME_MESSAGES.conflict };

  let job: { id: string; label: string; parsed: ParsedJob } | null = null;
  if (input.jobDescriptionId) {
    const owned = await ownedJob(userId, input.jobDescriptionId);
    if (!owned) return { ok: false, error: "That job description isn’t available any more." };
    if (!owned.parsed) return { ok: false, error: "That job description is still being read. Try again in a minute, or check without it." };
    job = { id: owned.id, label: jobLabel(owned.parsed), parsed: owned.parsed };
  }

  const snapshot = context.snapshot;
  const name = snapshot.content.basics.name.trim();

  const result = await runMetered(userId, "atsChecks", "resume.ats", async (meter): Promise<AtsOutcome> => {
    let extracted: { text: string; pages: number };
    try {
      const bytes = await renderResumePdf(snapshot, { title: name ? `${name} – Resume` : "Resume", author: name || "HireMentis user" });
      extracted = await extractPdfText(bytes);
    } catch (error) {
      console.error("[resumes] Could not render a resume for the ATS check.", error instanceof Error ? error.name : typeof error);
      throw new RejectedAnswerError("Your resume couldn’t be turned into a PDF for the check. Try again in a minute.");
    }
    const rules = ruleChecks({ snapshot, extracted, job: job?.parsed ?? null });
    const review = await reviewWriting(meter, userId, snapshot.content, extracted.text, job?.parsed ?? null);
    const report = composeReport({ snapshot, rules, review, job: job ? { id: job.id, label: job.label } : null, checkedAt: new Date() });

    // Save in a short transaction, only if the resume hasn't changed during the check.
    const saved = await getDatabase().$transaction(async (tx): Promise<AtsOutcome> => {
      if (!(await lockResume(tx, userId, input.resumeId))) return { gone: true };
      const current = await tx.resume.findUniqueOrThrow({ where: { id: input.resumeId }, select: { updatedAt: true } });
      if (current.updatedAt.toISOString() !== baseUpdatedAt) return { conflict: true };
      const row = await tx.resume.update({
        where: { id: input.resumeId },
        data: { ats: report, atsScore: report.score },
        select: { updatedAt: true },
      });
      return { report, updatedAt: row.updatedAt.toISOString() };
    });
    // A check whose result couldn't be kept isn't counted.
    if (!("report" in saved)) meter.rejectSoFar();
    return saved;
  });
  if (!result.ok) return result;
  const outcome = result.value;
  if ("conflict" in outcome) return { ok: false, conflict: true, error: RESUME_MESSAGES.conflict };
  if ("gone" in outcome) return notFound;
  revalidatePath("/resumes");
  return { ok: true, report: outcome.report, updatedAt: outcome.updatedAt, usage: result.usage };
}

/** resume.ats on the resume's bullets. With no bullets there's nothing to review, and no AI call is made. */
async function reviewWriting(
  meter: Meter,
  userId: string,
  content: ResumeContent,
  text: string,
  job: ParsedJob | null,
): Promise<AtsContentReview> {
  const bullets = bulletsForReview(content);
  if (!bullets.length && !content.summary) return { bullets: [], summaryProblem: null, topFixes: [] };
  const document = {
    text: text.slice(0, ATS_TEXT_CHARS),
    summary: content.summary,
    bullets: bullets.map((bullet) => ({ id: bullet.id, entry: bullet.entry, text: bullet.text })),
    target: job ? { title: job.title, skills: job.skills.map((skill) => skill.name) } : null,
  };
  const ids = new Set(bullets.map((bullet) => bullet.id));
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const { data } = await runStructured({
        feature: "resume.ats",
        prompt: resumeAtsPrompt,
        input: toInput(document),
        schema: atsContentReviewSchema,
        schemaName: "ats_content_review",
        userId,
        maxOutputTokens: 8_000,
        timeoutMs: AI_TIMEOUT_MS.ats,
        usageDb: meter.usageDb,
      });
      const scored = data.bullets.filter((entry) => ids.has(entry.bulletId));
      // A review that skipped most bullets would skew the score: ask again once.
      if (scored.length * 2 >= ids.size) return { ...data, bullets: scored };
    } catch (error) {
      if (!(error instanceof AiOutputError)) throw error;
    }
    if (attempt === 2) throw new RejectedAnswerError();
    meter.rejectSoFar();
  }
  throw new RejectedAnswerError();
}
