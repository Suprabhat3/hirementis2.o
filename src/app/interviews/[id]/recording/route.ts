import { getDatabase } from "@/lib/db";
import { isStorageConfigured, signedFileUrlById } from "@/lib/storage";
import { requireInterviewUser } from "@/modules/interviews/queries";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireInterviewUser(`/interviews/${id}/recording`);
  const interview = await getDatabase().interviewSession.findFirst({
    where: { id, userId: user.id, status: "COMPLETED" }, select: { audioFileId: true },
  });
  if (!interview?.audioFileId || !isStorageConfigured()) return new Response("Recording unavailable", { status: 404 });
  const signed = await signedFileUrlById(interview.audioFileId);
  return new Response(null, { status: 302, headers: { Location: signed, "Cache-Control": "private, no-store" } });
}
