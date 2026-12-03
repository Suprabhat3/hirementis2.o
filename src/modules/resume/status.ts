/**
 * Why a resume parse failed, as stored in ResumeUpload.parsed when its status
 * is FAILED. Browser-safe: the onboarding UI uses the messages below.
 */
export type ResumeParseFailure = {
  failure: true;
  reason: "no_text" | "unavailable" | "unreadable" | "unknown";
};

export const RESUME_FAILURE_MESSAGES: Record<ResumeParseFailure["reason"], string> = {
  no_text:
    "We couldn’t find any text in that file. It may be a scanned image. Upload a PDF exported from your editor, or fill in your details by hand.",
  unavailable: "Resume reading isn’t switched on yet. Fill in your details by hand for now.",
  unreadable: "We couldn’t make sense of that resume. Try another file, or fill in your details by hand.",
  unknown: "Something went wrong while reading your resume. Try again, or fill in your details by hand.",
};
