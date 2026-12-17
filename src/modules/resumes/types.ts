import type {
  Bullet,
  ResumeContent,
  ResumeItem,
  Section,
  SkillGroup,
} from "./content";

/*
 * Shapes shared by the editor, the AI actions and the ATS check
 * (docs/RESUME_BUILDER_PLAN.md § 4.3, § 5, § 7). Pure types and constants,
 * safe in the browser.
 */

// ---------- AI changes, after validation ----------

/** A text field that an AI change (or "Update from profile") can set. */
export type TextTarget =
  | { kind: "headline" }
  | { kind: "summary" }
  | { kind: "sectionTitle"; sectionId: string }
  | { kind: "itemField"; sectionId: string; itemId: string; field: ItemTextField }
  | { kind: "bullet"; sectionId: string; itemId: string; bulletId: string };

/** The plain-text fields of entries. Dates, ids and flags are never set by text changes. */
export type ItemTextField =
  | "title" | "company" | "location"
  | "institution" | "degree" | "field" | "grade"
  | "name" | "url"
  | "issuer"
  | "heading" | "subheading" | "date";

/**
 * One change, normalised and checked against the content it was made for.
 * Ids in here always exist in that content (or are new ids we made).
 */
export type ChangeOp =
  | { kind: "setText"; target: TextTarget; text: string }
  | { kind: "setTechStack"; sectionId: string; itemId: string; list: string[] }
  | { kind: "setSkillGroups"; sectionId: string; groups: SkillGroup[] }
  | { kind: "addBullet"; sectionId: string; itemId: string; afterBulletId: string | null; bullet: Bullet }
  | { kind: "removeBullet"; sectionId: string; itemId: string; bulletId: string }
  | { kind: "moveBullet"; sectionId: string; itemId: string; bulletId: string; toIndex: number }
  | { kind: "addItem"; sectionId: string; item: ResumeItem; toIndex: number | null }
  | { kind: "removeItem"; sectionId: string; itemId: string }
  | { kind: "moveItem"; sectionId: string; itemId: string; toIndex: number }
  | { kind: "addSection"; section: Section; toIndex: number | null }
  | { kind: "moveSection"; sectionId: string; toIndex: number }
  /** Swap an entry for a new copy in place (an unedited entry whose profile original changed). Keeps the entry's id. */
  | { kind: "replaceItem"; sectionId: string; itemId: string; item: ResumeItem };

/** A change as the review panel shows it: one card, kept or skipped on its own. */
export type ReviewChange = {
  /** Our id for the card. */
  id: string;
  /** Where it goes, e.g. "Experience › Razorpay › bullet 2". */
  where: string;
  /** The text before, or null for an addition. */
  before: string | null;
  /** The text after (for an entry: its heading line and bullets, one per line), or null for a removal. */
  after: string | null;
  /** One line from the AI on why. */
  reason: string;
  /** Numbers in `after` that weren't in the sources the AI was given: shown as "Check this" (§ 5.3). */
  checkNumbers: string[];
  /** Placeholders like "[how many users?]" in `after`. */
  placeholders: string[];
  /** True when `after` is one piece of text the user can edit before keeping it (setText, addBullet). */
  editable: boolean;
  op: ChangeOp;
};

/** Keyword strip above a tailoring review (§ 8). */
export type TailorKeyword = {
  skill: string;
  importance: "CORE" | "REQUIRED" | "PREFERRED";
  status: "on-resume" | "added" | "missing";
};

/** What every enhance, tailor and "add project" call returns to the editor for review. */
export type AiReview = {
  /** What this review was for, shown as the panel's heading ("Experience", "Whole resume", "Tailored for …"). */
  title: string;
  changes: ReviewChange[];
  /** Missing facts the AI needed, at most 3. "Answer and rewrite" sends them back with the answers. */
  questions: string[];
  note: string | null;
  keywords: TailorKeyword[] | null;
  /** Repeats the request with answers: present for enhance, absent for tailor and add-project. */
  rerun: EnhanceRequest | null;
};

// ---------- Requests from the editor ----------

export type EnhanceScope =
  | { kind: "resume" }
  | { kind: "summary" }
  | { kind: "section"; sectionId: string }
  | { kind: "item"; sectionId: string; itemId: string };

export type EnhanceRequest = {
  resumeId: string;
  scope: EnhanceScope;
  prompt: string;
  /** Answers to the AI's questions from the last round, for "Answer and rewrite". */
  answers: { question: string; answer: string }[];
};

/** Where the job for tailoring comes from (§ 8). */
export type TailorSource =
  | { kind: "goal" }
  | { kind: "saved"; jobDescriptionId: string }
  | { kind: "paste"; text: string };

export type AiActionError = { ok: false; error: string };

// ---------- ATS check ----------

export const ATS_AREAS = ["parsing", "structure", "keywords", "content"] as const;
export type AtsArea = (typeof ATS_AREAS)[number];

/** Where a problem is, so the panel can scroll the form to it. */
export type AtsLocation = { sectionId: string | null; itemId: string | null; bulletId: string | null };

export type AtsProblem = {
  message: string;
  fix: string;
  at: AtsLocation | null;
  /** A writing problem: "Fix with AI" opens that entry's Enhance prompt with this text. */
  aiPrompt: string | null;
};

export type AtsAreaResult = {
  area: AtsArea;
  label: string;
  points: number;
  max: number;
  problems: AtsProblem[];
  /** Shown when the area was skipped, e.g. "Add a job description to check keywords". */
  note: string | null;
};

/** Resume.ats: the last check, with what it was run on. */
export type AtsReport = {
  version: 1;
  /** contentHash() of what was checked, to tell when it's out of date. */
  hash: string;
  checkedAt: string;
  jobDescriptionId: string | null;
  jobLabel: string | null;
  score: number;
  areas: AtsAreaResult[];
  keywords: { skill: string; importance: "CORE" | "REQUIRED" | "PREFERRED"; found: boolean }[] | null;
  topFixes: string[];
};

export function atsScoreWord(score: number) {
  return score >= 80 ? "strong" : score >= 60 ? "fair" : "needs work";
}

// ---------- Suggestions and profile updates ----------

export type ProjectSuggestion = {
  taskId: string;
  title: string;
  link: string | null;
  completedAt: string | null;
};

export type SkillSuggestion = { name: string; level: number };

export type ProfileUpdateKind = "new-entry" | "changed-field" | "new-skill";

/** One line in "Review updates" (§ 4.6). */
export type ProfileUpdate = {
  id: string;
  kind: ProfileUpdateKind;
  /** "New role: Backend Intern at Razorpay", "Summary changed", "New skill: Docker". */
  label: string;
  before: string | null;
  after: string | null;
  op: ChangeOp;
};

export type ProfileUpdateList = {
  updates: ProfileUpdate[];
  /** Entries edited in the resume that the profile also changed: listed, never overwritten. */
  keptYours: string[];
};

/** Saved content and what it was saved from, for the editor's first render. */
export type EditorContent = ResumeContent;

// ---------- Page data passed to the editor ----------

/** A job description the user can tailor to or check keywords against. */
export type JobOption = {
  id: string;
  /** jobLabel(), or "The role in your job description" while it's still being read. */
  label: string;
  ready: boolean;
  /** The active goal's job description. Listed first. */
  fromGoal: boolean;
};

export type UsageCount = { used: number; limit: number };
export type ResumeUsageCounts = { resumeWrites: UsageCount; resumeTailors: UsageCount; atsChecks: UsageCount };

/** The key under which a tailored resume's review waits in sessionStorage until its editor opens. */
export const pendingReviewKey = (resumeId: string) => `hirementis:resume-review:${resumeId}`;
