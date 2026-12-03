import { z } from "zod";

/**
 * Validation shared by the onboarding forms (client) and actions (server).
 * Messages are user-facing: they name the fix (DESIGN.md › Voice).
 */

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `Keep ${label} under ${max} characters.`)
    .transform((value) => value || null)
    .nullable();

const requiredText = (max: number, label: string) =>
  z.string().trim().min(1, `Add the ${label}.`).max(max, `Keep the ${label} under ${max} characters.`);

const dateText = z
  .string()
  .regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/, "Pick a month and a 4-digit year.")
  .nullable();

const url = z
  .string()
  .trim()
  .max(300, "That link is too long.")
  .refine((value) => !value || /^(https?:\/\/)?[^\s.]+\.[^\s]{2,}$/i.test(value), "Enter a web address, like github.com/you.")
  .transform((value) => value || null)
  .nullable();

const lines = (maxItems: number, maxLength: number) =>
  z
    .array(z.string().trim().max(maxLength, `Keep each line under ${maxLength} characters.`))
    .max(maxItems, `Keep it to ${maxItems} lines or fewer.`)
    .transform((items) => items.filter(Boolean));

export const CURRENT_STATUSES = ["student", "working", "switching"] as const;

export const aboutSchema = z.object({
  name: requiredText(80, "your name"),
  location: optionalText(80, "your location"),
  currentStatus: z.enum(CURRENT_STATUSES, { error: "Choose the one that fits you best." }),
  targetRole: optionalText(80, "the role"),
});

export type AboutInput = z.input<typeof aboutSchema>;

export const reviewSchema = z.object({
  headline: optionalText(120, "your headline"),
  summary: optionalText(2000, "your summary"),
  yearsExperience: z
    .number({ error: "Enter a number of years, like 2 or 3.5." })
    .min(0, "Years can't be negative.")
    .max(60, "That's more than 60 years. Check the number.")
    .nullable(),
  links: z.object({ github: url, linkedin: url, portfolio: url, other: url }),
  experiences: z
    .array(
      z.object({
        title: requiredText(120, "job title"),
        company: requiredText(120, "company"),
        startDate: dateText,
        endDate: dateText,
        current: z.boolean(),
        description: optionalText(2000, "the description"),
        highlights: lines(20, 300),
      }),
    )
    .max(30),
  educations: z
    .array(
      z.object({
        institution: requiredText(160, "school or university"),
        degree: optionalText(120, "the degree"),
        field: optionalText(120, "the field"),
        startDate: dateText,
        endDate: dateText,
        grade: optionalText(40, "the grade"),
      }),
    )
    .max(15),
  projects: z
    .array(
      z.object({
        name: requiredText(120, "project name"),
        description: optionalText(2000, "the description"),
        techStack: lines(30, 60),
        url,
        highlights: lines(20, 300),
      }),
    )
    .max(30),
  certifications: z
    .array(
      z.object({
        name: requiredText(160, "certificate name"),
        issuer: optionalText(120, "the issuer"),
        issuedAt: dateText,
        url,
      }),
    )
    .max(30),
  skills: lines(100, 60),
});

export type ReviewInput = z.input<typeof reviewSchema>;
export type ReviewData = z.output<typeof reviewSchema>;

/** Field path → first error message, e.g. { "experiences.0.company": "Add the company." }. */
export type FieldErrors = Record<string, string>;

export function toFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    errors[key] ??= issue.message;
  }
  return errors;
}
