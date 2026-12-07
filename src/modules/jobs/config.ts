/** Reasons the quick check page shows when a job description couldn't be read (JobDescription.error). */
export const JOB_FAILED = "We couldn’t read that job description. Please try again.";
export const JOB_UNAVAILABLE = "Reading job descriptions isn’t available right now. Please try again later.";
export const JOB_NOT_A_JOB = "That doesn’t look like a job description. Paste the post itself: the role, what it involves and what it asks for.";
export const JOB_QUEUE_FAILED = "We couldn’t start reading your job description. Please save it again.";

/** Limits on what's kept from jd.parse, so pages and prompts stay readable. */
export const JOB_LIMITS = { responsibilities: 8, skills: 15, interviewHints: 6 } as const;
