import { PUBLIC_ATS_LIMITS } from "@/modules/resumes/config";
import { checkPublicResume, PUBLIC_ATS_MESSAGES, type PublicAtsTarget } from "@/modules/resumes/public-ats";

/** Reading the PDF plus one AI review, asked again once at most. */
export const maxDuration = 90;

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: string, status = 400) => reply({ ok: false, error }, status);

/**
 * The public ATS checker (docs/RESUME_BUILDER_PLAN.md § 14.2), open without
 * sign-in. POST multipart form data: "file" (a PDF), and either "role" (a
 * name from the popular roles) or "job" (a pasted job description).
 * Responds with { ok: true, report } or { ok: false, error } with the message
 * to show. A route handler, not a server action: a server action's body is
 * capped at 1 MB. The file is read in memory and never stored.
 *
 * Limits: 3 a day per browser, counted by the page, and a shared daily cap
 * on AI reviews here. Per-IP limits and a bot check are follow-ups.
 */
export async function POST(request: Request) {
  // Other sites can't spend the free checks from their pages.
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail("Not allowed.", 403);

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > PUBLIC_ATS_LIMITS.maxBytes + PUBLIC_ATS_LIMITS.jobDescriptionChars * 4 + 64 * 1024) {
    return fail(PUBLIC_ATS_MESSAGES.tooLarge, 413);
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return fail(PUBLIC_ATS_MESSAGES.empty);
  if (file.size > PUBLIC_ATS_LIMITS.maxBytes) return fail(PUBLIC_ATS_MESSAGES.tooLarge, 413);

  const role = String(form?.get("role") ?? "").trim();
  const job = String(form?.get("job") ?? "").replace(/\r\n?/g, "\n").trim();
  let target: PublicAtsTarget = { kind: "none" };
  if (job) {
    if (job.length < PUBLIC_ATS_LIMITS.jobDescriptionMinChars) return fail(PUBLIC_ATS_MESSAGES.jobTooShort);
    if (job.length > PUBLIC_ATS_LIMITS.jobDescriptionChars) return fail(PUBLIC_ATS_MESSAGES.jobTooLong);
    target = { kind: "job", text: job };
  } else if (role) target = { kind: "role", role };

  const bytes = new Uint8Array(await file.arrayBuffer());
  // The type comes from the bytes, not the name: "%PDF-".
  if (![0x25, 0x50, 0x44, 0x46, 0x2d].every((byte, index) => bytes[index] === byte)) return fail(PUBLIC_ATS_MESSAGES.wrongType, 415);

  try {
    const result = await checkPublicResume(bytes, target);
    return result.ok ? reply(result) : fail(result.error, 422);
  } catch (error) {
    console.error("[ats-check] The check failed.", error instanceof Error ? error.name : typeof error);
    return fail(PUBLIC_ATS_MESSAGES.failed, 500);
  }
}
