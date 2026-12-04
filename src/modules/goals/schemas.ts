import { z } from "zod";

/**
 * The Create my roadmap form (IMPLEMENTATION_PLAN.md § 5.4), checked the same
 * way in the browser and in the server action. Messages name the fix.
 */

/** Weekly time options. Planning sizes the roadmap to fit the one picked. */
export const HOURS_PER_WEEK = [
  { value: 3, label: "3 hours", detail: "A few evenings" },
  { value: 6, label: "6 hours", detail: "An hour most days" },
  { value: 10, label: "10 hours", detail: "Steady, serious" },
  { value: 15, label: "15 hours", detail: "A big push" },
  { value: 25, label: "25+ hours", detail: "Close to full time" },
] as const;

const HOURS = HOURS_PER_WEEK.map((option) => option.value) as number[];

/** Today as YYYY-MM-DD in the browser's or server's local calendar. */
export function todayText(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The latest target date the form accepts: three years out. */
export function latestDateText(now = new Date()) {
  return todayText(new Date(now.getFullYear() + 3, now.getMonth(), now.getDate()));
}

export const goalSchema = z.object({
  targetRole: z
    .string()
    .trim()
    .min(2, "Add the role you’re preparing for.")
    .max(120, "Keep the role under 120 characters."),
  hoursPerWeek: z.coerce
    .number({ error: "Pick how much time you can give each week." })
    .refine((value) => HOURS.includes(value), "Pick how much time you can give each week."),
  targetDate: z
    .string()
    .trim()
    .transform((value) => value || null)
    .nullable()
    .refine((value) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value), "Pick a date from the calendar.")
    // A day of slack either way, so time zones between browser and server don't reject today.
    .refine(
      (value) => value === null || value >= todayText(new Date(Date.now() - 86_400_000)),
      "That date has passed. Pick a date from today on, or leave it empty.",
    )
    .refine(
      (value) => value === null || value <= latestDateText(new Date(Date.now() + 86_400_000)),
      "Pick a date within the next three years, or leave it empty.",
    ),
  notes: z
    .string()
    .trim()
    .max(1000, "Keep this under 1,000 characters.")
    .transform((value) => value || null)
    .nullable(),
});

export type GoalInput = z.input<typeof goalSchema>;
