import { z } from "zod";

/*
 * Output schemas for the resume builder's AI features
 * (docs/RESUME_BUILDER_PLAN.md § 5). OpenAI strict structured output needs
 * every key present, so "not used" is null, never a missing key, and a change
 * is one flat object rather than a union. src/modules/resumes/changes.ts
 * checks each change against the content we sent and turns it into a ChangeOp.
 */

export const RAW_CHANGE_OPS = [
  "set_text",
  "add_bullet",
  "remove_bullet",
  "move_bullet",
  "add_entry",
  "remove_entry",
  "move_entry",
  "set_tech_stack",
  "set_skill_groups",
  "add_section",
  "move_section",
] as const;

export const RAW_TEXT_FIELDS = [
  "headline",
  "summary",
  "sectionTitle",
  "bullet",
  "title",
  "company",
  "location",
  "institution",
  "degree",
  "field",
  "grade",
  "name",
  "url",
  "issuer",
  "heading",
  "subheading",
  "date",
] as const;

export const RAW_SECTION_KINDS = ["experience", "education", "projects", "skills", "certifications", "custom"] as const;

const nullableText = z.string().nullable();

/** A whole new entry. Only the fields that fit the section's kind are read; the rest are null. */
export const rawEntrySchema = z.object({
  title: nullableText.describe("experience: job title"),
  company: nullableText.describe("experience: employer"),
  location: nullableText.describe("experience: city, or null"),
  start: nullableText.describe('"YYYY-MM" or "YYYY", only if the user gave it'),
  end: nullableText.describe('"YYYY-MM" or "YYYY", null while current or unknown'),
  current: z.boolean().nullable().describe("experience: still in this role"),
  institution: nullableText.describe("education: school or university"),
  degree: nullableText,
  field: nullableText.describe("education: field of study"),
  grade: nullableText,
  name: nullableText.describe("projects and certifications: the name"),
  url: nullableText,
  techStack: z.array(z.string()).nullable().describe("projects: tools used, only ones the sources name"),
  issuer: nullableText.describe("certifications: who issued it"),
  date: nullableText.describe('certifications: "YYYY-MM" or "YYYY"; custom: free text such as "2024"'),
  heading: nullableText.describe("custom sections: the entry's heading"),
  subheading: nullableText,
  bullets: z.array(z.string()).nullable().describe("2 to 5 bullets for experience and projects"),
});

export const rawChangeSchema = z.object({
  op: z.enum(RAW_CHANGE_OPS),
  sectionId: nullableText.describe("The id of the section this change is in. Null only for headline and summary, and for add_section."),
  itemId: nullableText.describe("The id of the entry, for changes inside an entry and for remove_entry / move_entry."),
  bulletId: nullableText.describe(
    "set_text on a bullet, remove_bullet, move_bullet: that bullet. add_bullet: the bullet to add it after, or null to add it at the end.",
  ),
  field: z.enum(RAW_TEXT_FIELDS).nullable().describe("set_text only: which text to set."),
  text: nullableText.describe("set_text: the new text. add_bullet: the new bullet."),
  list: z.array(z.string()).nullable().describe("set_tech_stack: the whole new list."),
  toIndex: z.number().int().nullable().describe("move_*: the new 0-based position. add_entry / add_section: where to insert, or null for the end."),
  entry: rawEntrySchema.nullable().describe("add_entry and add_section: the new entry. Null otherwise."),
  groups: z
    .array(z.object({ label: z.string(), skills: z.array(z.string()) }))
    .nullable()
    .describe("set_skill_groups, or add_section of kind skills: the whole new list of skill groups."),
  sectionKind: z.enum(RAW_SECTION_KINDS).nullable().describe("add_section only."),
  sectionTitle: nullableText.describe("add_section only: the heading, e.g. 'Projects'."),
  reason: z.string().describe("One short line for the user on why this change helps."),
});

export const rawChangeSetSchema = z.object({
  changes: z.array(rawChangeSchema).describe("The edits, in the order they should apply. Empty when nothing should change."),
  questions: z.array(z.string()).describe("Up to 3 short questions about facts you needed but weren't given."),
  note: nullableText.describe("Anything else the user should know, in one or two sentences. Null when there's nothing."),
});

export type RawChange = z.infer<typeof rawChangeSchema>;
export type RawEntry = z.infer<typeof rawEntrySchema>;
export type RawChangeSet = z.infer<typeof rawChangeSetSchema>;

/** resume.improve: three better versions of one bullet. */
export const improvedBulletsSchema = z.object({
  options: z.array(z.object({ text: z.string() })).describe("Exactly 3 alternatives, each a single bullet."),
});

/** resume.ats: a review of the writing. Scores are 0, 1 or 2. */
export const atsContentReviewSchema = z.object({
  bullets: z
    .array(
      z.object({
        bulletId: z.string(),
        action: z.number().int().describe("0: no verb or a weak one ('responsible for'). 1: a plain verb. 2: a strong, specific verb."),
        impact: z.number().int().describe("0: no result. 1: a vague result. 2: a clear, measurable or concrete result."),
        clarity: z.number().int().describe("0: hard to follow. 1: understandable. 2: crisp and specific."),
        weak: z.boolean().describe("True when this bullet is one of the weakest and worth rewriting."),
        problem: nullableText.describe("When weak: what's wrong, in one short sentence."),
        fix: nullableText.describe("When weak: how to fix it, in one short sentence, without inventing facts."),
      }),
    )
    .describe("One review per bullet id given."),
  summaryProblem: nullableText.describe("A problem with the summary, or null."),
  topFixes: z.array(z.string()).describe("Up to 5 most useful fixes for the whole resume, most useful first."),
});

export type AtsContentReview = z.infer<typeof atsContentReviewSchema>;

/**
 * resume.ats.public: the public checker's writing review of an uploaded PDF
 * (docs/RESUME_BUILDER_PLAN.md § 14.2). The same review, plus whether the
 * file is a resume at all and, for a pasted job description, its skills: one
 * call instead of two.
 */
export const atsPublicReviewSchema = z.object({
  isResume: z.boolean().describe("False when the text is not a resume or CV (an article, a form, a job post, random text)."),
  ...atsContentReviewSchema.shape,
  jobTitle: z.string().describe("The job title from the job description, or an empty string when none was given."),
  jobSkills: z
    .array(
      z.object({
        name: z.string().describe("A plain, common skill name as a resume would write it, e.g. 'SQL', 'React', 'Financial modelling'."),
        importance: z.enum(["CORE", "REQUIRED", "PREFERRED"]).describe("CORE: the job is built on it. REQUIRED: listed as a must. PREFERRED: a plus."),
      }),
    )
    .describe("Up to 15 skills the job description asks for, most important first. Empty when no job description was given."),
});

export type AtsPublicReview = z.infer<typeof atsPublicReviewSchema>;
