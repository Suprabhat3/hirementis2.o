import { z } from "zod";

/**
 * What the AI extracts from a resume (feature `resume.parse`). The shape
 * mirrors Profile, Experience, Education, Project and Certification in
 * prisma/schema.prisma, so the review screen can save it field by field.
 *
 * OpenAI strict structured output needs every key present, so "unknown" is
 * `null` rather than a missing key. Dates stay as text ("2023-06", "2021")
 * because resumes rarely give a full date; the save step turns them into
 * DateTime values.
 */

const date = z
  .string()
  .nullable()
  .describe('Year and month as "YYYY-MM", or "YYYY" when only the year is given. Null if not stated.');

const list = z.array(z.string());

export const parsedResumeSchema = z.object({
  basics: z.object({
    name: z.string().nullable(),
    headline: z.string().nullable().describe("The person's own one-line title, e.g. 'Frontend developer'."),
    location: z.string().nullable(),
    summary: z.string().nullable(),
    currentStatus: z
      .enum(["student", "working", "switching"])
      .nullable()
      .describe("Only if the resume makes it clear. 'switching' means moving into a different field."),
    yearsExperience: z.number().nullable().describe("Total years of professional work, not counting study."),
    links: z.array(
      z.object({
        kind: z.enum(["github", "linkedin", "portfolio", "other"]),
        url: z.string(),
      }),
    ),
  }),
  experiences: z.array(
    z.object({
      company: z.string(),
      title: z.string(),
      startDate: date,
      endDate: date,
      current: z.boolean(),
      description: z.string().nullable(),
      highlights: list.describe("Achievements and responsibilities, one per item, in the resume's own words."),
    }),
  ),
  educations: z.array(
    z.object({
      institution: z.string(),
      degree: z.string().nullable(),
      field: z.string().nullable(),
      startDate: date,
      endDate: date,
      grade: z.string().nullable(),
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      description: z.string().nullable(),
      techStack: list,
      url: z.string().nullable(),
      highlights: list,
    }),
  ),
  certifications: z.array(
    z.object({
      name: z.string(),
      issuer: z.string().nullable(),
      issuedAt: date,
      url: z.string().nullable(),
    }),
  ),
  skills: z
    .array(
      z.object({
        name: z.string().describe("The skill as written, e.g. 'React', 'SQL', 'Stakeholder management'."),
        evidence: z.string().nullable().describe("Where the resume shows it, in a few words. Null if only listed."),
      }),
    )
    .describe("Every skill mentioned anywhere, without duplicates."),
});

export type ParsedResume = z.infer<typeof parsedResumeSchema>;

/** What ResumeUpload.parsed stores: the draft plus where it came from. */
export type ResumeParseDraft = {
  resume: ParsedResume;
  model: string;
  promptVersion: string;
  parsedAt: string;
};

/** File types we accept, and the largest file we take. */
export const RESUME_FILE_TYPES = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
} as const;

export type ResumeFileKind = (typeof RESUME_FILE_TYPES)[keyof typeof RESUME_FILE_TYPES];

export const RESUME_MAX_BYTES = 4 * 1024 * 1024;
