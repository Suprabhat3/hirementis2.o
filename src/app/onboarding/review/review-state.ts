import { EMPTY_MONTH_YEAR, monthYearFromText, monthYearToText, type MonthYear } from "@/modules/onboarding/month-year";
import type { ReviewInput } from "@/modules/onboarding/schemas";

/**
 * The review form keeps everything as strings the inputs can show, and turns
 * it into ReviewInput only when saving. Lists that people type one per line
 * (highlights) or comma-separated (tech stack) stay as raw text until then.
 */

// Entries loaded from the server get stable keys (same on server and client
// render); entries added in the browser get counter keys.
let counter = 0;
const newKey = () => `new-${++counter}`;

export type ExperienceForm = {
  key: string;
  title: string;
  company: string;
  start: MonthYear;
  end: MonthYear;
  current: boolean;
  description: string;
  highlights: string;
};

export type EducationForm = {
  key: string;
  institution: string;
  degree: string;
  field: string;
  start: MonthYear;
  end: MonthYear;
  grade: string;
};

export type ProjectForm = {
  key: string;
  name: string;
  description: string;
  techStack: string;
  url: string;
  highlights: string;
};

export type CertificationForm = { key: string; name: string; issuer: string; issued: MonthYear; url: string };

export type ReviewForm = {
  headline: string;
  summary: string;
  yearsExperience: string;
  links: { github: string; linkedin: string; portfolio: string; other: string };
  experiences: ExperienceForm[];
  educations: EducationForm[];
  projects: ProjectForm[];
  certifications: CertificationForm[];
  skills: string[];
};

export const blankExperience = (): ExperienceForm => ({
  key: newKey(),
  title: "",
  company: "",
  start: EMPTY_MONTH_YEAR,
  end: EMPTY_MONTH_YEAR,
  current: false,
  description: "",
  highlights: "",
});

export const blankEducation = (): EducationForm => ({
  key: newKey(),
  institution: "",
  degree: "",
  field: "",
  start: EMPTY_MONTH_YEAR,
  end: EMPTY_MONTH_YEAR,
  grade: "",
});

export const blankProject = (): ProjectForm => ({ key: newKey(), name: "", description: "", techStack: "", url: "", highlights: "" });

export const blankCertification = (): CertificationForm => ({ key: newKey(), name: "", issuer: "", issued: EMPTY_MONTH_YEAR, url: "" });

const text = (value: string | null | undefined) => value ?? "";

export function formFromInput(input: ReviewInput): ReviewForm {
  return {
    headline: text(input.headline),
    summary: text(input.summary),
    yearsExperience: input.yearsExperience == null ? "" : String(input.yearsExperience),
    links: {
      github: text(input.links.github),
      linkedin: text(input.links.linkedin),
      portfolio: text(input.links.portfolio),
      other: text(input.links.other),
    },
    experiences: input.experiences.map((item, index) => ({
      key: `experiences-${index}`,
      title: item.title,
      company: item.company,
      start: monthYearFromText(item.startDate),
      end: monthYearFromText(item.endDate),
      current: item.current,
      description: text(item.description),
      highlights: item.highlights.join("\n"),
    })),
    educations: input.educations.map((item, index) => ({
      key: `educations-${index}`,
      institution: item.institution,
      degree: text(item.degree),
      field: text(item.field),
      start: monthYearFromText(item.startDate),
      end: monthYearFromText(item.endDate),
      grade: text(item.grade),
    })),
    projects: input.projects.map((item, index) => ({
      key: `projects-${index}`,
      name: item.name,
      description: text(item.description),
      techStack: item.techStack.join(", "),
      url: text(item.url),
      highlights: item.highlights.join("\n"),
    })),
    certifications: input.certifications.map((item, index) => ({
      key: `certifications-${index}`,
      name: item.name,
      issuer: text(item.issuer),
      issued: monthYearFromText(item.issuedAt),
      url: text(item.url),
    })),
    skills: input.skills,
  };
}

const perLine = (value: string) => value.split("\n").map((line) => line.replace(/^[\s•·*-]+/, "").trim());
const perComma = (value: string) => value.split(",").map((item) => item.trim());

/** A year typed as "3,5" or "3.5" both count. Anything else is sent as-is so validation can name it. */
function years(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  if (!trimmed) return null;
  return Number(trimmed);
}

export function inputFromForm(form: ReviewForm): ReviewInput {
  return {
    headline: form.headline,
    summary: form.summary,
    yearsExperience: years(form.yearsExperience),
    links: form.links,
    experiences: form.experiences.map((item) => ({
      title: item.title,
      company: item.company,
      startDate: monthYearToText(item.start),
      endDate: item.current ? null : monthYearToText(item.end),
      current: item.current,
      description: item.description,
      highlights: perLine(item.highlights),
    })),
    educations: form.educations.map((item) => ({
      institution: item.institution,
      degree: item.degree,
      field: item.field,
      startDate: monthYearToText(item.start),
      endDate: monthYearToText(item.end),
      grade: item.grade,
    })),
    projects: form.projects.map((item) => ({
      name: item.name,
      description: item.description,
      techStack: perComma(item.techStack),
      url: item.url,
      highlights: perLine(item.highlights),
    })),
    certifications: form.certifications.map((item) => ({
      name: item.name,
      issuer: item.issuer,
      issuedAt: monthYearToText(item.issued),
      url: item.url,
    })),
    skills: form.skills,
  };
}
