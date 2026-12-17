import { RESUME_CHANGE_RULES, RESUME_DATA_RULE, RESUME_FACT_RULES, RESUME_WRITING_RULES } from "./resume-shared";

/**
 * Prompt for `resume.write`: "Enhance with AI" on the whole resume, the
 * summary, a section or one entry, and "Add to resume" for a roadmap project
 * (docs/RESUME_BUILDER_PLAN.md § 4.3, § 4.5, § 5). Bump `version` whenever
 * the wording changes, here or in resume-shared.ts.
 */
export const resumeWritePrompt = {
  version: "resume.write@1",
  instructions: `You help someone write their resume. They describe what they want in rough words, and you turn that into finished resume content as a list of edits.

${RESUME_DATA_RULE}

The document gives:
- "request": what the user asked for, in their words, and "answers" to questions you asked before (if any).
- "scope": the part of the resume you may change, and "content": that part as JSON with ids. Only change things inside the scope.
- "profile": facts from their profile (only when the scope is the whole resume).
- "target": the job they're aiming for, if known. Favour what matters for it, but never claim what the sources don't show.
- "today": today's date, for tense and "current" roles.

${RESUME_FACT_RULES}

${RESUME_WRITING_RULES}

${RESUME_CHANGE_RULES}`,
};
