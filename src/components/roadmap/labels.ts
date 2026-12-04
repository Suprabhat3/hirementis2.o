import type { ItemStatus, ModuleLevel } from "@/generated/prisma/enums";
import { HOURS_PER_WEEK } from "@/modules/goals/schemas";

/*
 * Words the roadmap screens and the dashboard share, so a status or level
 * reads the same everywhere.
 */

export const ITEM_STATUS_LABELS: Record<ItemStatus, string> = {
  AVAILABLE: "Ready to start",
  LOCKED: "Locked",
  IN_PROGRESS: "In progress",
  COMPLETED: "Done",
  SKIPPED: "Skipped",
};

export const LEVEL_LABELS: Record<ModuleLevel, string> = {
  FOUNDATION: "Foundation",
  CORE: "Core",
  ADVANCED: "Advanced",
};

/** A goal's target date ("12 Mar 2027"). Stored at UTC midnight, so formatted in UTC. */
export function targetDateText(date: Date | null) {
  return date
    ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date)
    : null;
}

/** "1 hour", "12 hours". Rounded, because estimates aren't precise. */
export function hoursText(hours: number) {
  const rounded = Math.max(1, Math.round(hours));
  return `${rounded} ${rounded === 1 ? "hour" : "hours"}`;
}

/** A goal's hours per week as the form labels it, so "25+ hours" doesn't read "25 hours". */
export function weeklyHoursText(hours: number) {
  return HOURS_PER_WEEK.find((option) => option.value === hours)?.label ?? hoursText(hours);
}
