import { parsedJobSchema, type JobSeniority, type JobSkill, type ParsedJob, type SkillImportance } from "@/lib/ai/schemas/job";

/*
 * Reading JobDescription.parsed and comparing it with the user's skills
 * (IMPLEMENTATION_PLAN.md § 5.11). Pure, so client components can use it too.
 */

/** JobDescription.parsed, or null when it's empty or not in the expected shape. */
export function readParsedJob(value: unknown): ParsedJob | null {
  const parsed = parsedJobSchema.safeParse(value);
  return parsed.success && parsed.data.isJobDescription ? parsed.data : null;
}

/** The goal's name for a job: "Backend Engineer at Razorpay". Fits Goal.targetRole (120 characters). */
export function jobLabel(job: Pick<ParsedJob, "title" | "company">) {
  const title = job.title.trim() || "The role in your job description";
  const company = job.company?.trim();
  return (company ? `${title} at ${company}` : title).slice(0, 120);
}

/** Shown on the goal while the post is still being read. Replaced by jobLabel once it's parsed. */
export const UNREAD_JOB_LABEL = "The role in your job description";

export const SENIORITY_LABEL: Record<JobSeniority, string> = {
  INTERN: "Internship",
  ENTRY: "Entry level",
  MID: "Mid level",
  SENIOR: "Senior",
  LEAD: "Lead",
};

export const IMPORTANCE_LABEL: Record<SkillImportance, string> = {
  CORE: "Core",
  REQUIRED: "Required",
  PREFERRED: "Nice to have",
};

/** A skill at this UserSkill level (0–5) or above counts as ready for the job. */
export const READY_LEVEL = 3;

export type SkillCoverage = JobSkill & {
  /** The user's level (0–5) for the matching skill, or null when it hasn't been judged yet. */
  level: number | null;
  status: "ready" | "building" | "gap" | "unknown";
};

/** Lower-case words without punctuation, so "Node.js" and "NodeJS" meet. Also used by the resume builder's keyword checks. */
export function normaliseSkillName(name: string) {
  return normalise(name);
}

function normalise(name: string) {
  return name.toLowerCase().replace(/\.js\b/g, "js").replace(/[^a-z0-9+#]+/g, " ").trim();
}

/**
 * Each skill the job asks for, with the user's level for it. roadmap.assess
 * names skills the way the job post does, so most match exactly; a skill
 * whose name starts with the other's ("SQL" and "SQL query tuning") also counts.
 */
export function jobCoverage(job: ParsedJob, skills: { name: string; level: number }[]): SkillCoverage[] {
  const known = skills.map((skill) => ({ key: normalise(skill.name), level: skill.level })).filter((skill) => skill.key);
  return job.skills.map((skill) => {
    const key = normalise(skill.name);
    const exact = known.find((entry) => entry.key === key);
    const close = exact ?? known.find((entry) => entry.key.startsWith(`${key} `) || key.startsWith(`${entry.key} `));
    const level = close ? close.level : null;
    const status = level === null ? "unknown" : level >= READY_LEVEL ? "ready" : level >= 1 ? "building" : "gap";
    return { ...skill, level, status };
  });
}

/** How many of the core and required skills are ready, for "4 of 7 must-haves ready". */
export function mustHaveCount(coverage: SkillCoverage[]) {
  const musts = coverage.filter((skill) => skill.importance !== "PREFERRED");
  return { ready: musts.filter((skill) => skill.status === "ready").length, total: musts.length };
}

/** The job as prompt text, for roadmap.questions, roadmap.assess, roadmap.plan and interview.plan. */
export function jobSection(job: ParsedJob) {
  const lines = [
    `Title: ${job.title || "not given"}`,
    job.company ? `Company: ${job.company}` : null,
    job.seniority ? `Level: ${SENIORITY_LABEL[job.seniority]}` : null,
    `About the job: ${job.summary}`,
    job.responsibilities.length ? `Responsibilities:\n${job.responsibilities.map((line) => `- ${line}`).join("\n")}` : null,
    job.skills.length
      ? `Skills it asks for (most important first):\n${job.skills
          .map((skill) => `- ${skill.name} [${IMPORTANCE_LABEL[skill.importance]}]${skill.detail ? `: ${skill.detail}` : ""}`)
          .join("\n")}`
      : null,
    job.interviewHints.length ? `Likely interview topics:\n${job.interviewHints.map((line) => `- ${line}`).join("\n")}` : null,
  ];
  return `## Job description (this is the goal)\n${lines.filter(Boolean).join("\n")}`;
}
