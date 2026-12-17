import "server-only";

import { extractText, getDocumentProxy } from "unpdf";

import { findPopularRole } from "@/modules/onboarding/roles";
import { AiOutputError, isAiConfigured, runStructured } from "@/lib/ai";
import { resumeAtsPublicPrompt } from "@/lib/ai/prompts/resume-ats-public";
import { atsPublicReviewSchema, type AtsPublicReview } from "@/lib/ai/schemas/resume";

import { RejectedAnswerError, runReserved, type Meter } from "./ai-limits";
import type { KeywordSkill, ReviewBullet } from "./ats";
import { composePublicReport, readResumeText, reviewBullets, type ExtractedPdf, type PublicAtsReport } from "./ats-text";
import { AI_TIMEOUT_MS, PUBLIC_ATS_LIMITS } from "./config";
import { roleSkillsFor } from "./role-skills";

/*
 * The public ATS checker's server side (docs/RESUME_BUILDER_PLAN.md § 14.2).
 * The PDF is read in memory and never stored; the AI call is anonymous
 * (no user id) and OpenAI doesn't keep it. Writing reviews share one daily
 * cap across every visitor; past it, the check still runs the rules.
 */

const FEATURE = "resume.ats.public";
const TEXT_CHARS = 12_000;

export const PUBLIC_ATS_MESSAGES = {
  empty: "Choose a PDF of your resume to check.",
  wrongType: "That file isn’t a PDF. Export your resume as a PDF and upload that.",
  tooLarge: `That PDF is over ${PUBLIC_ATS_LIMITS.maxBytes / 1024 / 1024} MB. Export it again without large images.`,
  tooManyPages: `That PDF has more than ${PUBLIC_ATS_LIMITS.maxPages} pages. A resume is one or two.`,
  unreadable: "That PDF couldn’t be opened. It may be damaged or password-protected: export it again and retry.",
  noText: "We couldn’t read any text in this PDF. ATS software can’t either: export it from your editor as a text PDF.",
  notResume: "This doesn’t look like a resume. Upload your resume as a PDF.",
  unknownRole: "Pick a role from the list, or paste a job description.",
  jobTooShort: "That job description is too short to check against. Paste the whole post.",
  jobTooLong: `That job description is too long. Paste up to ${PUBLIC_ATS_LIMITS.jobDescriptionChars.toLocaleString("en-IN")} characters.`,
  failed: "The check couldn’t run just now. Try again in a minute.",
} as const;

const NOTES = {
  noJob: "Pick a role or paste a job description to check keywords.",
  busy: "Writing review is busy today: sign up free to get it.",
  aiOff: "Writing review isn’t available right now.",
  aiFailed: "Writing review couldn’t run just now. Check again in a minute for the full score.",
  jobBusy: "Reading a pasted job description needs the writing review, which is busy today. Pick a role from the list instead.",
  jobUnread: "We couldn’t find the skills in that job description. Try picking a role from the list.",
} as const;

export type PublicAtsTarget = { kind: "none" } | { kind: "role"; role: string } | { kind: "job"; text: string };

export type PublicAtsResult = { ok: true; report: PublicAtsReport } | { ok: false; error: string };

class CheckError extends Error {
  constructor(public readonly userMessage: string) {
    super(userMessage);
    this.name = "CheckError";
  }
}

/** Read the PDF the way ATS software does: its text, in content order, and its page count. */
async function readPdf(bytes: Uint8Array): Promise<ExtractedPdf> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    pdf = await getDocumentProxy(bytes);
  } catch {
    throw new CheckError(PUBLIC_ATS_MESSAGES.unreadable);
  }
  try {
    if (pdf.numPages > PUBLIC_ATS_LIMITS.maxPages) throw new CheckError(PUBLIC_ATS_MESSAGES.tooManyPages);
    const { text } = await extractText(pdf, { mergePages: true });
    // Under ~100 characters is almost always a scanned image.
    if (text.replace(/\s+/g, "").length < 100) throw new CheckError(PUBLIC_ATS_MESSAGES.noText);
    return { text, pages: pdf.numPages };
  } catch (error) {
    if (error instanceof CheckError) throw error;
    throw new CheckError(PUBLIC_ATS_MESSAGES.unreadable);
  } finally {
    await pdf.loadingTask.destroy().catch(() => undefined);
  }
}

/** Check a visitor's resume. `bytes` must already be sniffed as a PDF within the size limit. */
export async function checkPublicResume(bytes: Uint8Array, target: PublicAtsTarget): Promise<PublicAtsResult> {
  let roleSkills: KeywordSkill[] | null = null;
  if (target.kind === "role") {
    roleSkills = roleSkillsFor(target.role);
    if (!roleSkills) return { ok: false, error: PUBLIC_ATS_MESSAGES.unknownRole };
  }

  let extracted: ExtractedPdf;
  try {
    extracted = await readPdf(bytes);
  } catch (error) {
    if (error instanceof CheckError) return { ok: false, error: error.userMessage };
    console.error("[ats-check] Could not read a PDF.", error instanceof Error ? error.name : typeof error);
    return { ok: false, error: PUBLIC_ATS_MESSAGES.failed };
  }

  const resume = readResumeText(extracted.text);
  const bullets = reviewBullets(resume, PUBLIC_ATS_LIMITS.maxBullets);
  const job = target.kind === "job" ? target.text : null;

  let review: AtsPublicReview | null = null;
  let writingNote: string = NOTES.aiOff;
  if (isAiConfigured()) {
    const run = await runReserved(
      {
        lockKey: FEATURE,
        userId: null,
        feature: FEATURE,
        // Rejected answers cost money too, so the shared cap counts them.
        hasRoom: async (tx) =>
          (await tx.aiUsage.count({
            where: { userId: null, feature: { in: [FEATURE, `${FEATURE}.rejected`] }, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
          })) < PUBLIC_ATS_LIMITS.aiReviewsPerDay,
      },
      (meter) => reviewWriting(meter, extracted, bullets, job),
    );
    if (run.ok) review = run.value;
    else if (run.limited) writingNote = NOTES.busy;
    else if (run.error === PUBLIC_ATS_MESSAGES.notResume) return { ok: false, error: PUBLIC_ATS_MESSAGES.notResume };
    else writingNote = NOTES.aiFailed;
  }

  let skills: KeywordSkill[] | null = roleSkills;
  let keywordNote: string = NOTES.noJob;
  let jobLabel: string | null = target.kind === "role" ? (findPopularRole(target.role)?.name ?? target.role) : null;
  if (target.kind === "job") {
    const jobSkills = review?.jobSkills.filter((skill) => skill.name.trim()).slice(0, 15) ?? [];
    if (jobSkills.length) {
      skills = jobSkills;
      jobLabel = review?.jobTitle.trim() || "the job description you pasted";
    } else keywordNote = review ? NOTES.jobUnread : NOTES.jobBusy;
  }

  return {
    ok: true,
    report: composePublicReport({
      extracted,
      resume,
      bullets,
      skills,
      keywordNote,
      jobLabel,
      review,
      writingNote,
      jobAsked: target.kind !== "none",
      checkedAt: new Date(),
    }),
  };
}

/** One anonymous writing review, asked again once when it skipped most bullets. */
async function reviewWriting(meter: Meter, extracted: ExtractedPdf, bullets: ReviewBullet[], job: string | null): Promise<AtsPublicReview> {
  const document = {
    text: extracted.text.slice(0, TEXT_CHARS),
    bullets: bullets.map((bullet) => ({ id: bullet.id, text: bullet.text })),
    job,
  };
  const ids = new Set(bullets.map((bullet) => bullet.id));
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const { data } = await runStructured({
        feature: FEATURE,
        prompt: resumeAtsPublicPrompt,
        input: JSON.stringify(document).replaceAll("<", "\\u003c"),
        schema: atsPublicReviewSchema,
        schemaName: "ats_public_review",
        userId: null,
        maxOutputTokens: 8_000,
        timeoutMs: AI_TIMEOUT_MS.ats,
        usageDb: meter.usageDb,
      });
      if (!data.isResume) throw new RejectedAnswerError(PUBLIC_ATS_MESSAGES.notResume);
      const scored = data.bullets.filter((entry) => ids.has(entry.bulletId));
      if (scored.length * 2 >= ids.size) return { ...data, bullets: scored };
    } catch (error) {
      if (!(error instanceof AiOutputError)) throw error;
    }
    if (attempt === 2) throw new RejectedAnswerError();
    meter.rejectSoFar();
  }
  throw new RejectedAnswerError();
}
