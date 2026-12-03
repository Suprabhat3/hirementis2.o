import { getDatabase } from "@/lib/db";
import { readSession } from "@/modules/auth/session";
import type { ResumeParseFailure } from "@/modules/resume/status";

/** The parse status of one of the signed-in user's uploads. Polled by the import step. */
export async function GET(request: Request, { params }: RouteContext<"/api/resume-uploads/[id]">) {
  const session = await readSession(request.headers);
  if (!session?.user.emailVerified) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const upload = await getDatabase().resumeUpload.findFirst({
    where: { id, userId: session.user.id },
    select: { status: true, parsed: true },
  });
  if (!upload) return Response.json({ error: "not_found" }, { status: 404 });

  const reason = upload.status === "FAILED" ? ((upload.parsed as ResumeParseFailure | null)?.reason ?? "unknown") : null;
  return Response.json(
    { status: upload.status, reason },
    { headers: { "Cache-Control": "no-store" } },
  );
}
