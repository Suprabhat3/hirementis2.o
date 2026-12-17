import { getDatabase } from "@/lib/db";
import { readContent, readDesign, readTemplateKey } from "@/modules/resumes/content";
import { renderResumePdf } from "@/modules/resumes/pdf/server";
import { requireResumeUser } from "@/modules/resumes/queries";
import { lockResume, writeVersion, type VersionSnapshot } from "@/modules/resumes/versions";

/**
 * Download a resume as a PDF (docs/RESUME_BUILDER_PLAN.md § 9). Rendered on
 * every request and never stored. The downloaded state is kept as an EXPORTED
 * version when it differs from the latest version, so the user can always
 * find what they sent out. That write only locks the resume row, so the
 * editor's autosave token (updatedAt) doesn't change.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireResumeUser(`/resumes/${id}`);
  const db = getDatabase();
  const row = await db.resume.findFirst({
    where: { id, userId: user.id },
    select: { templateKey: true, design: true, content: true },
  });
  const content = row ? readContent(row.content) : null;
  if (!row || !content) return new Response("Resume not found", { status: 404 });
  const snapshot: VersionSnapshot = { templateKey: readTemplateKey(row.templateKey), design: readDesign(row.design), content };

  try {
    await db.$transaction(async (tx) => {
      if (await lockResume(tx, user.id, id)) await writeVersion(tx, id, "EXPORTED", snapshot, { onlyIfChanged: true });
    });
  } catch (error) {
    // The history entry is a convenience; the download still goes ahead.
    console.error("[resumes] Could not save the downloaded version.", error instanceof Error ? error.name : typeof error);
  }

  const name = content.basics.name.trim();
  let bytes: Uint8Array;
  try {
    bytes = await renderResumePdf(snapshot, { title: name ? `${name} – Resume` : "Resume", author: name });
  } catch (error) {
    console.error("[resumes] Could not render a PDF.", error instanceof Error ? error.name : typeof error);
    return new Response("The PDF couldn't be made. Please try again.", { status: 500 });
  }

  return new Response(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": contentDisposition(name),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** "Zoë Martín" → filename "Zoe-Martin-Resume.pdf" for old clients, and filename* "Zoë-Martín-Resume.pdf" (UTF-8) for the rest. */
function contentDisposition(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  const unicode = [...words, "Resume"].join("-").replace(/[\\/:*?"<>|]+/g, "");
  const ascii = unicode.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/[^A-Za-z0-9-]+/g, "").replace(/-{2,}/g, "-").replace(/^-|-$/g, "") || "Resume";
  return `attachment; filename="${ascii}.pdf"; filename*=UTF-8''${encodeURIComponent(`${unicode}.pdf`)}`;
}
