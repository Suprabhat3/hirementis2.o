import { eventType } from "inngest";
import { z } from "zod";

/**
 * Every event the app sends. Trigger functions with these and send them with
 * `inngest.send(resumeUploaded.create({ ... }))`, so names and payloads stay typed.
 */

/** A resume file is stored and its ResumeUpload row exists (status PENDING). */
export const resumeUploaded = eventType("resume/uploaded", {
  schema: z.object({
    resumeUploadId: z.string(),
    userId: z.string(),
  }),
});
