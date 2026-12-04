/**
 * The onboarding wizard's steps. User.onboardingStep counts finished steps:
 * 0 = nothing yet, 1 = about you, 2 = resume (uploaded or skipped), 3 = review.
 * The goal and the quick check aren't onboarding steps: they live on
 * Create my roadmap (/roadmap/new), which the done page leads to.
 */
export const ONBOARDING_STEPS = [
  { slug: "about", label: "About you", path: "/onboarding/about" },
  { slug: "resume", label: "Your resume", path: "/onboarding/resume" },
  { slug: "review", label: "Review", path: "/onboarding/review" },
] as const;

export type OnboardingSlug = (typeof ONBOARDING_STEPS)[number]["slug"];

/** onboardingStep value once every built step is finished. */
export const ONBOARDING_COMPLETE = ONBOARDING_STEPS.length;

export const ONBOARDING_DONE_PATH = "/onboarding/done";

/** Where someone with this many finished steps should be. */
export function pathForProgress(finished: number) {
  return finished >= ONBOARDING_COMPLETE ? ONBOARDING_DONE_PATH : ONBOARDING_STEPS[finished].path;
}

/** How many steps must be finished before this one can be opened. */
export function requiredProgress(slug: OnboardingSlug) {
  return ONBOARDING_STEPS.findIndex((step) => step.slug === slug);
}
