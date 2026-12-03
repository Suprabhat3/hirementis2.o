import "server-only";

import { inngest } from "@/inngest/client";
import { resumeUploaded } from "@/inngest/events";
import { AiOutputError, AiUnavailableError, runStructured } from "@/lib/ai";
import { resumeParsePrompt } from "@/lib/ai/prompts/resume-parse";
import { getDatabase } from "@/lib/db";
import { StorageUnavailableError, downloadPrivateFile } from "@/lib/storage";

import { EmptyResumeError, extractResumeText } from "./extract-text";
import { parsedResumeSchema, type ResumeParseDraft } from "./schemas";
import type { ResumeParseFailure } from "./status";

/**
 * `resume/uploaded` → download → extract text → AI parse → save draft
 * (IMPLEMENTATION_PLAN.md § 9). The draft waits in ResumeUpload.parsed for the
 * user to review; nothing is written to Profile until they confirm.
 *
 * Expected failures (no text, AI off, unusable output) are saved at once with
 * a reason the UI can explain. Anything else is retried, then saved as "unknown".
 */
export const parseResumeJob = inngest.createFunction(
  {
    id: "parse-resume",
    triggers: [resumeUploaded],
    retries: 3,
    // One parse per upload at a time, even if the event is sent twice.
    concurrency: { key: "event.data.resumeUploadId", limit: 1 },
    onFailure: async ({ event }) => {
      await saveFailure(event.data.event.data.resumeUploadId, "unknown");
    },
  },
  async ({ event, step }) => {
    const { resumeUploadId, userId } = event.data;

    const filePath = await step.run("mark-processing", async () => {
      const upload = await getDatabase().resumeUpload.findFirst({
        where: { id: resumeUploadId, userId },
        select: { filePath: true, status: true },
      });
      if (!upload || upload.status === "DONE") return null;
      await getDatabase().resumeUpload.update({ where: { id: resumeUploadId }, data: { status: "PROCESSING" } });
      return upload.filePath;
    });
    if (!filePath) return { skipped: true };

    // One step, so the resume text itself is never stored in Inngest's step history.
    const outcome = await step.run("extract-and-parse", async () => {
      try {
        const kind = filePath.toLowerCase().endsWith(".docx") ? "docx" : "pdf";
        const text = await extractResumeText(await downloadPrivateFile(filePath), kind);
        const { data, model, promptVersion } = await runStructured({
          feature: "resume.parse",
          prompt: resumeParsePrompt,
          input: text,
          schema: parsedResumeSchema,
          schemaName: "parsed_resume",
          userId,
        });
        const draft: ResumeParseDraft = { resume: data, model, promptVersion, parsedAt: new Date().toISOString() };
        return { ok: true as const, draft };
      } catch (error) {
        const reason = expectedFailure(error);
        if (!reason) throw error;
        return { ok: false as const, reason };
      }
    });

    await step.run("save-result", async () => {
      if (!outcome.ok) return saveFailure(resumeUploadId, outcome.reason);
      await getDatabase().resumeUpload.update({
        where: { id: resumeUploadId },
        data: { status: "DONE", parsed: outcome.draft },
      });
    });

    return { ok: outcome.ok };
  },
);

function expectedFailure(error: unknown): ResumeParseFailure["reason"] | null {
  if (error instanceof EmptyResumeError) return "no_text";
  if (error instanceof AiUnavailableError || error instanceof StorageUnavailableError) return "unavailable";
  if (error instanceof AiOutputError) return "unreadable";
  return null;
}

async function saveFailure(resumeUploadId: string, reason: ResumeParseFailure["reason"]) {
  const failure: ResumeParseFailure = { failure: true, reason };
  await getDatabase().resumeUpload.updateMany({
    where: { id: resumeUploadId, status: { not: "DONE" } },
    data: { status: "FAILED", parsed: failure },
  });
}
