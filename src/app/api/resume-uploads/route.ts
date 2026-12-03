import { getDatabase } from "@/lib/db";
import { readSession } from "@/modules/auth/session";
import { submitResume } from "@/modules/resume/service";

/** Uploads per user per hour. Each one costs an AI call. */
const HOURLY_LIMIT = 10;

/**
 * POST a resume as multipart form data (field "file"). Responds with
 * { resumeUploadId } to poll at /api/resume-uploads/:id, or { error } with a
 * reason the client turns into a message.
 */
export async function POST(request: Request) {
  const session = await readSession(request.headers);
  if (!session?.user.emailVerified) return Response.json({ error: "unauthorized" }, { status: 401 });
  const userId = session.user.id;

  const recent = await getDatabase().resumeUpload.count({
    where: { userId, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
  });
  if (recent >= HOURLY_LIMIT) return Response.json({ error: "rate_limited" }, { status: 429 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "empty" }, { status: 400 });

  try {
    const result = await submitResume(userId, file);
    if (!result.ok) {
      const status = result.reason === "unavailable" || result.reason === "failed" ? 503 : 400;
      return Response.json({ error: result.reason }, { status });
    }
    return Response.json({ resumeUploadId: result.resumeUploadId }, { status: 201 });
  } catch (error) {
    console.error("[resume] Upload failed.", error);
    return Response.json({ error: "failed" }, { status: 500 });
  }
}
