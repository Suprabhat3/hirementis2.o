import { z } from "zod";

/*
 * Output schema for `jd.parse` (IMPLEMENTATION_PLAN.md § 5.11), stored on
 * JobDescription.parsed. OpenAI strict structured output needs every key
 * present, so "nothing" is null or an empty list, never a missing key.
 */

export const JOB_SENIORITIES = ["INTERN", "ENTRY", "MID", "SENIOR", "LEAD"] as const;
/** core: the job is built on it. required: listed as a must. preferred: a plus. */
export const SKILL_IMPORTANCE = ["CORE", "REQUIRED", "PREFERRED"] as const;

export const parsedJobSchema = z.object({
  isJobDescription: z
    .boolean()
    .describe("False when the text is not a job post or role description (a resume, an article, random text)."),
  title: z.string().describe("The job title as the post writes it, e.g. 'Backend Engineer'. Empty when there is none."),
  company: z.string().nullable().describe("The hiring company, or null when the post doesn't name one."),
  seniority: z.enum(JOB_SENIORITIES).nullable().describe("The level the post asks for, or null when it doesn't say."),
  summary: z.string().describe("Two sentences on what the job is, in plain words."),
  responsibilities: z.array(z.string()).describe("Up to 8 main things the person will do, each one short sentence."),
  skills: z
    .array(
      z.object({
        name: z.string().describe("A plain, common skill name, e.g. 'SQL', 'REST API design', 'Stakeholder communication'."),
        importance: z.enum(SKILL_IMPORTANCE),
        detail: z.string().describe("What the post asks for with it, under 120 characters, e.g. 'Designing schemas for high write volume'."),
      }),
    )
    .describe("Up to 15 skills the post asks for, most important first."),
  interviewHints: z
    .array(z.string())
    .describe("Up to 6 things the interview is likely to probe, read from the post, e.g. 'Debugging production incidents'."),
});

export type ParsedJob = z.infer<typeof parsedJobSchema>;
export type JobSkill = ParsedJob["skills"][number];
export type JobSeniority = (typeof JOB_SENIORITIES)[number];
export type SkillImportance = (typeof SKILL_IMPORTANCE)[number];
