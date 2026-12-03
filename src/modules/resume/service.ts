import "server-only";

import { inngest } from "@/inngest/client";
import { resumeUploaded } from "@/inngest/events";
import { isAiConfigured } from "@/lib/ai";
import { getDatabase } from "@/lib/db";
import { deleteFile, isStorageConfigured, uploadPrivateFile } from "@/lib/storage";
import { warnOnce } from "@/lib/warn-once";

import { sniffResumeKind } from "./extract-text";
import { RESUME_MAX_BYTES } from "./schemas";

export type SubmitResumeResult =
  | { ok: true; resumeUploadId: string }
  | { ok: false; reason: "unavailable" | "too_large" | "wrong_type" | "empty" | "failed" };

/** True when resume upload and parsing can run (storage and AI keys are set). */
export function isResumeImportAvailable() {
  return isStorageConfigured() && isAiConfigured();
}

/**
 * Store a resume privately and queue it for parsing. The caller must have
 * checked the session: `userId` is trusted here.
 *
 * The file's type is read from its bytes, not its name, so a renamed file
 * can't slip through. Poll the returned ResumeUpload for the result.
 */
export async function submitResume(userId: string, file: File): Promise<SubmitResumeResult> {
  if (!isResumeImportAvailable()) return { ok: false, reason: "unavailable" };
  if (file.size === 0) return { ok: false, reason: "empty" };
  if (file.size > RESUME_MAX_BYTES) return { ok: false, reason: "too_large" };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffResumeKind(bytes);
  if (!kind) return { ok: false, reason: "wrong_type" };

  // A fixed name: the user's own file name can carry personal data or odd characters.
  const stored = await uploadPrivateFile({ bytes, fileName: `resume.${kind}`, folder: "resumes", userId });

  const upload = await getDatabase().resumeUpload.create({
    data: { userId, fileId: stored.fileId, filePath: stored.filePath },
    select: { id: true },
  });

  try {
    await inngest.send(resumeUploaded.create({ resumeUploadId: upload.id, userId }));
  } catch (error) {
    warnOnce(
      "inngest-send",
      "[inngest] Could not queue a background job. Locally, start the Inngest dev server with `pnpm dev:inngest`. In production, set INNGEST_EVENT_KEY.",
    );
    console.error("[resume] Could not queue resume parsing.", error);
    await getDatabase().resumeUpload.update({
      where: { id: upload.id },
      data: { status: "FAILED", parsed: { failure: true, reason: "unavailable" } },
    });
    await deleteFile(stored.fileId).catch(() => undefined);
    return { ok: false, reason: "failed" };
  }

  return { ok: true, resumeUploadId: upload.id };
}
