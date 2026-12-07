/**
 * Product rules for interview feedback reports (docs/PHASE_8_PLAN.md § 1).
 * Pure values only, so client components can import them too.
 */

export const VERDICTS = {
  STRONG: { label: "Strong", min: 7.5 },
  LEAN_HIRE: { label: "Lean hire", min: 5.5 },
  NOT_YET: { label: "Not yet", min: 0 },
} as const;
export type Verdict = keyof typeof VERDICTS;

/** Score tags pair a number with a word (DESIGN.md › Feedback). */
export const SCORE_WORDS = [
  { min: 7.5, word: "strong", tone: "met" },
  { min: 5.5, word: "fair", tone: "fair" },
  { min: 0, word: "gap", tone: "gap" },
] as const;
export type ScoreTone = (typeof SCORE_WORDS)[number]["tone"];

export const SKILL_UPDATE = {
  /** How far one interview moves an existing skill towards what it showed. */
  pull: 0.4,
  confidenceGain: 0.15,
  /** Confidence for a skill the interview revealed for the first time. */
  newSkillConfidence: 0.3,
} as const;

/** Goal.readiness = progress × weight + recent interview scores × (1 − weight). */
export const READINESS = { progressWeight: 0.6, recentReports: 3 } as const;

export const REPORT = {
  maxFollowUps: 2,
  earlierAttempts: 5,
  /** Inngest retries before the report is FAILED and the credit refunded. */
  retries: 3,
} as const;

export const REPORT_FAILED = "We couldn’t write your report.";
export const REPORT_UNAVAILABLE = "Reports aren’t available right now.";
export const REPORT_TOO_SHORT = "This call was too short for a report.";
/** Retrying can't help with this one, so the page offers no Try again. */
export const REPORT_NOTHING_ASKED = "The interviewer didn’t reach any questions, so there was nothing to score.";

/** Delivery bands. Each has a good range; outside it the meter turns copper. */
export const DELIVERY = {
  version: 1,
  pace: { slow: 110, fast: 170, max: 220, unit: "wpm" },
  answerSeconds: { brief: 20, long: 150, max: 240 },
  pauseSeconds: { quick: 3, considered: 6, long: 5, max: 12 },
  crutchesPer100: { rare: 2, noticeable: 4, max: 8 },
} as const;

/**
 * Verbal crutches counted in the candidate's words. Deepgram drops um/uh, but
 * they're listed so a transcriber that keeps them is counted automatically.
 * "like" only counts between commas, where it's a filler rather than a verb.
 */
export const CRUTCHES: { label: string; pattern: RegExp }[] = [
  { label: "um", pattern: /\b(?:um+|erm)\b/gi },
  { label: "uh", pattern: /\b(?:uh+|er)\b/gi },
  { label: "hmm", pattern: /\bhm+\b/gi },
  { label: "basically", pattern: /\bbasically\b/gi },
  { label: "actually", pattern: /\bactually\b/gi },
  { label: "literally", pattern: /\bliterally\b/gi },
  { label: "you know", pattern: /\byou know\b(?!\s+(?:what|how|why|when|where|that|the|a|an)\b)/gi },
  // Only at the start of a sentence or clause; "what I mean" is not a filler.
  { label: "I mean", pattern: /(?:^|[.,;!?]\s*)I mean\b/gi },
  // "what kind of database" is a real question, so a determiner before it doesn't count.
  { label: "sort of", pattern: /(?<!\b(?:what|this|that|the|a|which|any|some|every|one|same|different|each)\s)\bsort of\b/gi },
  { label: "kind of", pattern: /(?<!\b(?:what|this|that|the|a|which|any|some|every|one|same|different|each)\s)\bkind of\b/gi },
  { label: "like", pattern: /,\s*like\s*,/gi },
];
