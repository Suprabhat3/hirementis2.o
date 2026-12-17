import {
  CONTENT_SCHEMA_VERSION,
  TEXT_LIMITS,
  bulletsFrom,
  emptySection,
  newId,
  type CertificationItem,
  type EducationItem,
  type ExperienceItem,
  type ProjectItem,
  type ResumeBasics,
  type ResumeContent,
  type ResumeLink,
  type Section,
} from "./content";

/*
 * Turning the profile into resume content (docs/RESUME_BUILDER_PLAN.md § 3).
 * Code only, no AI. Pure, so profile-diff.ts and scripts can use it too.
 */

/** The profile as resume builder code reads it. Dates are "YYYY-MM" text. */
export type ProfileFacts = {
  name: string;
  email: string;
  headline: string | null;
  summary: string | null;
  location: string | null;
  links: ProfileLinks;
  skillNames: string[];
  experiences: {
    company: string;
    title: string;
    start: string | null;
    end: string | null;
    current: boolean;
    description: string | null;
    highlights: string[];
  }[];
  educations: {
    institution: string;
    degree: string | null;
    field: string | null;
    start: string | null;
    end: string | null;
    grade: string | null;
  }[];
  projects: { name: string; description: string | null; techStack: string[]; url: string | null; highlights: string[] }[];
  certifications: { name: string; issuer: string | null; date: string | null; url: string | null }[];
};

export type ProfileLinks = { github: string | null; linkedin: string | null; portfolio: string | null; other: string | null };

const LINK_LABELS: Record<keyof ProfileLinks, string> = {
  linkedin: "LinkedIn",
  github: "GitHub",
  portfolio: "Portfolio",
  other: "Website",
};

/** Profile.links JSON, with anything unexpected dropped. */
export function readProfileLinks(value: unknown): ProfileLinks {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const pick = (key: keyof ProfileLinks) => {
    const link = record[key];
    return typeof link === "string" && link.trim() ? link.trim() : null;
  };
  return { github: pick("github"), linkedin: pick("linkedin"), portfolio: pick("portfolio"), other: pick("other") };
}

export function linksFromProfile(links: ProfileLinks): ResumeLink[] {
  return (Object.keys(LINK_LABELS) as (keyof ProfileLinks)[])
    .filter((key) => links[key])
    .slice(0, TEXT_LIMITS.links)
    .map((key) => ({ id: newId(), label: LINK_LABELS[key], url: displayUrl(links[key]!) }));
}

/** "https://www.github.com/jane/" → "github.com/jane": shorter on the page, and ATS software still reads it as a link. */
export function displayUrl(url: string) {
  return url.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "").slice(0, TEXT_LIMITS.url);
}

const clip = (value: string | null | undefined, max: number) => {
  const trimmed = value?.replace(/\s+/g, " ").trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

const fromProfileOrigin = () => ({ from: "profile" as const, ref: null });

/** Newest first: current roles, then by start date. Missing dates go last. */
function byRecency<T extends { start: string | null; current?: boolean }>(list: T[]) {
  return [...list].sort((a, b) => {
    if (Boolean(a.current) !== Boolean(b.current)) return a.current ? -1 : 1;
    return (b.start ?? "").localeCompare(a.start ?? "");
  });
}

/** One profile experience as a resume entry. The description's sentences lead when there are no highlights. */
export function experienceFromProfile(entry: ProfileFacts["experiences"][number]): ExperienceItem {
  const lines = entry.highlights.length ? entry.highlights : splitSentences(entry.description);
  return {
    id: newId(),
    origin: fromProfileOrigin(),
    hidden: false,
    title: clip(entry.title, TEXT_LIMITS.short) ?? "",
    company: clip(entry.company, TEXT_LIMITS.short) ?? "",
    location: null,
    start: entry.start,
    end: entry.current ? null : entry.end,
    current: entry.current,
    bullets: bulletsFrom(lines),
  };
}

export function educationFromProfile(entry: ProfileFacts["educations"][number]): EducationItem {
  return {
    id: newId(),
    origin: fromProfileOrigin(),
    hidden: false,
    institution: clip(entry.institution, TEXT_LIMITS.short) ?? "",
    degree: clip(entry.degree, TEXT_LIMITS.short),
    field: clip(entry.field, TEXT_LIMITS.short),
    start: entry.start,
    end: entry.end,
    grade: clip(entry.grade, TEXT_LIMITS.short),
    bullets: [],
  };
}

export function projectFromProfile(entry: ProfileFacts["projects"][number]): ProjectItem {
  const lines = entry.highlights.length ? entry.highlights : splitSentences(entry.description);
  return {
    id: newId(),
    origin: fromProfileOrigin(),
    hidden: false,
    name: clip(entry.name, TEXT_LIMITS.short) ?? "",
    url: entry.url ? displayUrl(entry.url) : null,
    techStack: entry.techStack.map((skill) => skill.trim().slice(0, TEXT_LIMITS.skill)).filter(Boolean).slice(0, TEXT_LIMITS.skillsPerGroup),
    bullets: bulletsFrom(lines),
  };
}

export function certificationFromProfile(entry: ProfileFacts["certifications"][number]): CertificationItem {
  return {
    id: newId(),
    origin: fromProfileOrigin(),
    hidden: false,
    name: clip(entry.name, TEXT_LIMITS.short) ?? "",
    issuer: clip(entry.issuer, TEXT_LIMITS.short),
    date: entry.date,
    url: entry.url ? displayUrl(entry.url) : null,
  };
}

/** Sentences of a free-text description, for bullets when the profile has no highlights. */
function splitSentences(text: string | null) {
  if (!text) return [];
  return text
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z])/)
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter((line) => line.length > 2);
}

/** Skills without duplicates (case and spacing ignored), in the order given. */
export function uniqueSkills(names: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of names) {
    const clean = name.replace(/\s+/g, " ").trim().slice(0, TEXT_LIMITS.skill);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.slice(0, TEXT_LIMITS.skillsPerGroup);
}

/**
 * A new resume from the profile. Sections that would be empty are left out;
 * the user can add them back from "Add section".
 *
 * `contact` carries the phone and links from the user's most recently edited
 * resume, since the profile has no phone. Profile links are used otherwise.
 */
export function fromProfile(profile: ProfileFacts, contact?: Pick<ResumeBasics, "phone" | "links"> | null): ResumeContent {
  const sections: Section[] = [];
  const add = (section: Section, size: number) => {
    if (size) sections.push(section);
  };

  const experience = emptySection("experience");
  if (experience.kind === "experience") {
    experience.items = byRecency(profile.experiences).slice(0, TEXT_LIMITS.entriesPerSection).map(experienceFromProfile);
    add(experience, experience.items.length);
  }
  const projects = emptySection("projects");
  if (projects.kind === "projects") {
    projects.items = profile.projects.slice(0, TEXT_LIMITS.entriesPerSection).map(projectFromProfile);
    add(projects, projects.items.length);
  }
  const education = emptySection("education");
  if (education.kind === "education") {
    education.items = byRecency(profile.educations).slice(0, TEXT_LIMITS.entriesPerSection).map(educationFromProfile);
    add(education, education.items.length);
  }
  const skills = emptySection("skills");
  if (skills.kind === "skills") {
    const names = uniqueSkills(profile.skillNames);
    if (names.length) skills.groups = [{ id: newId(), label: "Skills", skills: names }];
    add(skills, names.length);
  }
  const certifications = emptySection("certifications");
  if (certifications.kind === "certifications") {
    certifications.items = [...profile.certifications]
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
      .slice(0, TEXT_LIMITS.entriesPerSection)
      .map(certificationFromProfile);
    add(certifications, certifications.items.length);
  }

  // Someone still studying with little work history leads with education.
  const workCount = profile.experiences.length;
  if (workCount === 0) {
    const index = sections.findIndex((section) => section.kind === "education");
    if (index > 0) sections.unshift(...sections.splice(index, 1));
  }

  return {
    schema: CONTENT_SCHEMA_VERSION,
    basics: {
      name: clip(profile.name, TEXT_LIMITS.name) ?? "",
      headline: clip(profile.headline, TEXT_LIMITS.headline) ?? "",
      email: clip(profile.email, TEXT_LIMITS.contact) ?? "",
      phone: contact?.phone ?? "",
      location: clip(profile.location, TEXT_LIMITS.contact) ?? "",
      links: contact?.links.length
        ? contact.links.map((link) => ({ ...link, id: newId() }))
        : linksFromProfile(profile.links),
    },
    summary: clip(profile.summary, TEXT_LIMITS.summary),
    sections,
  };
}

// ---------- Natural keys, for "Update from profile" (profile rows are recreated on save, so their ids aren't stable) ----------

const key = (...parts: (string | null | undefined)[]) =>
  parts.map((part) => (part ?? "").toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim()).join("|");

export const naturalKey = {
  experience: (entry: { company: string; title: string; start: string | null }) => key(entry.company, entry.title, entry.start),
  education: (entry: { institution: string; degree: string | null }) => key(entry.institution, entry.degree),
  project: (entry: { name: string }) => key(entry.name),
  certification: (entry: { name: string }) => key(entry.name),
  skill: (name: string) => key(name),
};
