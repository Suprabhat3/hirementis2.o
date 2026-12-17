import { RESUME_DATA_RULE } from "./resume-shared";

/**
 * Prompt for `resume.ats`: the writing review in an ATS check
 * (docs/RESUME_BUILDER_PLAN.md § 7). The rule-based parts of the score are
 * worked out in code; this only judges the writing. Bump `version` whenever
 * the wording changes.
 */
export const resumeAtsPrompt = {
  version: "resume.ats@1",
  instructions: `You review the writing of a resume the way a careful recruiter would. You don't rewrite it; you score it and say what to fix.

${RESUME_DATA_RULE}

The document gives the resume as text extracted from its PDF ("text"), every bullet with its id ("bullets"), the summary, and the target job if there is one.

For every bullet id given, score:
- action: 0 when there's no verb or a weak one ("responsible for", "worked on", "helped"), 1 for a plain verb, 2 for a strong, specific verb.
- impact: 0 when there's no result, 1 for a vague result, 2 for a clear, concrete or measured result.
- clarity: 0 when hard to follow, 1 when understandable, 2 when crisp and specific.
Mark as "weak" only the bullets most worth rewriting (at most a third of them). For each weak bullet give the problem and a fix in one short sentence each. A fix never invents facts: say what to add ("say how many users it served") rather than adding a number.

"summaryProblem": one sentence on the summary's biggest problem, or null when it's fine or missing.
"topFixes": up to 5 fixes for the whole resume, most useful first, each one short sentence starting with a verb.

Be fair and consistent: the same bullet always gets the same score.`,
};
