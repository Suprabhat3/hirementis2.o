/** COMPANY is practice for the active goal's job description (IMPLEMENTATION_PLAN.md § 5.11). */
export const INTERVIEW_TYPES = ["TECHNICAL", "BEHAVIORAL", "COMPANY"] as const;
export const INTERVIEW_LENGTHS = [10, 20] as const;
export type PracticeType = (typeof INTERVIEW_TYPES)[number];
export type InterviewLength = (typeof INTERVIEW_LENGTHS)[number];

export const QUESTION_COUNTS = { 10: [3, 4], 20: [6, 8] } as const;
export const OPEN_INTERVIEW_STATUSES = ["PLANNING", "READY", "IN_PROGRESS"] as const;
export const INTERVIEW_XP = 100;
/** The browser's Vapi key is only used to create the call, so it can be short-lived. */
export const START_KEY_MINUTES = 2;
/** How long a one-time call token can bind a new call to its session. */
export const START_TOKEN_MINUTES = 10;
/** Connection attempts per session; a call where the candidate never spoke gives the attempt back to the lobby. */
export const MAX_CONNECT_ATTEMPTS = 3;
export const RECONCILE_BUFFER_MINUTES = 10;
/** A call still IN_PROGRESS this long after its planned end is failed and refunded. */
export const IN_PROGRESS_DEADLINE_MINUTES = 60;
/** A PROCESSING session that still hasn't settled after this long is failed and refunded. */
export const PROCESSING_DEADLINE_HOURS = 24;
export const VAPI_UNAVAILABLE = "Interviews aren’t available right now.";
export const LOBBY_EXPIRED = "This interview expired before it started.";
export const CALL_FAILED = "The call dropped on our side.";
export const CALL_LOST = "We lost track of this call, so it wasn’t counted.";
export const NO_JOB = "Add a job description to your goal first, then practise for that job.";
export const NO_ANSWER = "The call ended before you spoke, so it wasn’t counted.";

export function interviewTypeLabel(type: string) {
  if (type === "COMPANY") return "Job-specific";
  return type === "HR" ? type : type.toLowerCase().replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
}

export function formatTime(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
