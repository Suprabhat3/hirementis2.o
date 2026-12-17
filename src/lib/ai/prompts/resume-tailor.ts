import { RESUME_CHANGE_RULES, RESUME_DATA_RULE, RESUME_FACT_RULES, RESUME_WRITING_RULES } from "./resume-shared";

/**
 * Prompt for `resume.tailor`: adapting a copy of a resume to one job
 * description (docs/RESUME_BUILDER_PLAN.md § 8). Bump `version` whenever the
 * wording changes, here or in resume-shared.ts.
 */
export const resumeTailorPrompt = {
  version: "resume.tailor@1",
  instructions: `You tailor a resume to one job description, as a list of edits the user will review.

${RESUME_DATA_RULE}

The document gives the whole resume as JSON with ids ("content"), facts from the user's profile ("profile"), the job ("job") with the skills it asks for, and today's date.

Tailoring:
- Reorder sections, entries and bullets, and reword headline, summary and bullets, so the job's skills that the user really has are easy to see. Use the job's own words for a skill when the user's text shows that skill.
- Never add a skill, tool or claim the user hasn't shown in the resume or profile. List the job's skills they would need to show first in "note", in one or two sentences.
- Drop or shorten what doesn't help for this job only when the resume is long; never remove an entire job history entry.
- A focused set of strong edits beats many small ones. At most 20 changes.

${RESUME_FACT_RULES}

${RESUME_WRITING_RULES}

${RESUME_CHANGE_RULES}`,
};
