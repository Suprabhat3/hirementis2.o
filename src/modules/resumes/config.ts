import type { TemplateKey } from "./content";

/*
 * Settings and shared copy for the resume builder (docs/RESUME_BUILDER_PLAN.md).
 * Limits live here, not in the database, so changing them is a deploy.
 * The daily AI limits sit with the others in DAILY_LIMITS (src/modules/credits/plans.ts).
 */

export const RESUME_LIMITS = {
  /** Resumes per user, tailored copies included. */
  resumes: 20,
  /** Automatic versions kept per resume. Every MANUAL version is kept as well. */
  automaticVersions: 30,
  /** Longest prompt the user can type into "Enhance with AI". */
  promptChars: 2000,
  /** Longest pasted job description, the same as a job goal. */
  jobDescriptionChars: 20_000,
  titleChars: 80,
  versionLabelChars: 60,
  /** Undo steps kept in the editor, cleared on reload. */
  undoSteps: 50,
} as const;

/** Timing in the editor, in milliseconds. */
export const EDITOR_TIMING = {
  autosaveMs: 1500,
  previewMs: 400,
} as const;

/** How long an AI call in a request may take before the user sees an error. */
export const AI_TIMEOUT_MS = {
  write: 60_000,
  improve: 30_000,
  tailor: 90_000,
  ats: 60_000,
} as const;

/**
 * The public ATS checker (docs/RESUME_BUILDER_PLAN.md § 14.2). The browser
 * limit is a courtesy kept in localStorage; the AI cap is real and shared by
 * every anonymous check.
 */
export const PUBLIC_ATS_LIMITS = {
  /** Checks per browser per day, counted in localStorage. */
  checksPerBrowserPerDay: 3,
  /** AI writing reviews per day across all anonymous visitors. Past it, the check runs the rules only. */
  aiReviewsPerDay: 300,
  maxBytes: 5 * 1024 * 1024,
  maxPages: 4,
  /** Bullets sent to the writing review. */
  maxBullets: 40,
  jobDescriptionChars: 20_000,
  /** Shorter than this isn't a job description. */
  jobDescriptionMinChars: 120,
} as const;

export const TEMPLATES: Record<TemplateKey, { label: string; description: string }> = {
  classic: { label: "Classic", description: "A serif page with centred name. Calm and traditional." },
  modern: { label: "Modern", description: "Clean sans with an accent colour for headings." },
  compact: { label: "Compact", description: "Dense and tidy, for fitting more on one page." },
};

export const FONT_SIZE_LABELS = { small: "Small", medium: "Medium", large: "Large" } as const;
export const SPACING_LABELS = { tight: "Tight", normal: "Normal", relaxed: "Relaxed" } as const;
export const PAPER_LABELS = { A4: "A4", LETTER: "US Letter" } as const;

export const RESUME_MESSAGES = {
  notFound: "This resume isn't available. It may have been deleted.",
  conflict: "This resume was changed in another tab. Reload to see the latest version before editing here.",
  saveFailed: "Couldn't save. Retrying…",
  limitReached: `You have ${RESUME_LIMITS.resumes} resumes, the most you can keep. Delete one to make another.`,
  aiUnavailable: "AI help isn't available right now. Your resume is saved; please try again in a few minutes.",
  aiRejected: "The AI's answer didn't fit your resume. Please try again.",
  writesUsed: "You've used today's AI edits. Your resume is saved. Try again tomorrow.",
  tailorsUsed: "You've tailored the most resumes you can today. Try again tomorrow.",
  atsUsed: "You've run today's ATS checks. Try again tomorrow.",
  onboarding: "Finish setting up your profile first.",
} as const;
