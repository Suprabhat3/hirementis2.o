import type { CreditBalance } from "./service";

/** "14 Jan" in the user's time zone. Falls back to UTC if the stored zone is unknown. */
export function formatResetDate(date: Date, timeZone: string) {
  const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  try {
    return new Intl.DateTimeFormat("en-GB", { ...options, timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(date);
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "1 roadmap · 2 interviews left · resets 14 Jan" */
export function creditsSummary(balance: CreditBalance, timeZone: string) {
  const roadmaps = plural(balance.roadmaps.left, "roadmap", "roadmaps");
  const interviews = plural(balance.interviews.left, "interview", "interviews");
  return `${roadmaps} · ${interviews} left · resets ${formatResetDate(balance.window.end, timeZone)}`;
}
