import { RESUME_DATA_RULE, RESUME_FACT_RULES, RESUME_WRITING_RULES } from "./resume-shared";

/**
 * Prompt for `resume.improve`: three better versions of one bullet
 * (docs/RESUME_BUILDER_PLAN.md § 5). Bump `version` whenever the wording changes.
 */
export const resumeImprovePrompt = {
  version: "resume.improve@1",
  instructions: `You rewrite one resume bullet three ways so the user can pick the best.

${RESUME_DATA_RULE}

The document gives the bullet, the entry it belongs to (title, company or project, tools, its other bullets) and the target job if known.

${RESUME_FACT_RULES}

${RESUME_WRITING_RULES}

Return exactly 3 options in "options". Make them meaningfully different: for example one focused on the result, one on how it was done, one shorter. Each is a single bullet under 30 words. Keep every fact from the original.`,
};
