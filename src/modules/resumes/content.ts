import { z } from "zod";

/*
 * What a resume holds (docs/RESUME_BUILDER_PLAN.md § 3), stored in
 * Resume.content and ResumeVersion.content. Shared by the editor, the server
 * actions, the PDF templates and the AI, so it stays pure: no server or
 * browser APIs.
 *
 * Every list item has a stable `id`, so AI changes, undo and the version
 * history can point at exactly one thing.
 */

export const CONTENT_SCHEMA_VERSION = 1;

/** Text limits, shown as hints in the editor and checked again on save. */
export const TEXT_LIMITS = {
  name: 100,
  headline: 120,
  contact: 120,
  summary: 600,
  bullet: 300,
  short: 120,
  sectionTitle: 40,
  skill: 60,
  url: 300,
  bulletsPerEntry: 8,
  entriesPerSection: 20,
  skillsPerGroup: 40,
  skillGroups: 10,
  links: 5,
  sections: 12,
} as const;

// ---------- Primitives ----------

const id = z.string().min(1).max(64);
const text = (max: number) => z.string().max(max);
const optionalText = (max: number) => z.string().max(max).nullable();

/** "YYYY-MM" or "YYYY", the same format as onboarding (src/modules/onboarding/month-year.ts). */
export const resumeDateSchema = z
  .string()
  .regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/)
  .nullable();

export const ORIGINS = ["profile", "task", "user", "ai"] as const;
export type Origin = (typeof ORIGINS)[number];

/** Where an entry came from. `ref` is the task id for a roadmap project. */
export const originSchema = z.object({
  from: z.enum(ORIGINS),
  ref: z.string().max(64).nullable(),
});

export const bulletSchema = z.object({ id, text: text(TEXT_LIMITS.bullet) });
const bullets = z.array(bulletSchema).max(TEXT_LIMITS.bulletsPerEntry);

const itemBase = { id, origin: originSchema, hidden: z.boolean() };

export const experienceItemSchema = z.object({
  ...itemBase,
  title: text(TEXT_LIMITS.short),
  company: text(TEXT_LIMITS.short),
  location: optionalText(TEXT_LIMITS.short),
  start: resumeDateSchema,
  end: resumeDateSchema,
  current: z.boolean(),
  bullets,
});

export const educationItemSchema = z.object({
  ...itemBase,
  institution: text(TEXT_LIMITS.short),
  degree: optionalText(TEXT_LIMITS.short),
  field: optionalText(TEXT_LIMITS.short),
  start: resumeDateSchema,
  end: resumeDateSchema,
  grade: optionalText(TEXT_LIMITS.short),
  bullets,
});

export const projectItemSchema = z.object({
  ...itemBase,
  name: text(TEXT_LIMITS.short),
  url: optionalText(TEXT_LIMITS.url),
  techStack: z.array(text(TEXT_LIMITS.skill)).max(TEXT_LIMITS.skillsPerGroup),
  bullets,
});

export const certificationItemSchema = z.object({
  ...itemBase,
  name: text(TEXT_LIMITS.short),
  issuer: optionalText(TEXT_LIMITS.short),
  date: resumeDateSchema,
  url: optionalText(TEXT_LIMITS.url),
});

export const customItemSchema = z.object({
  ...itemBase,
  heading: text(TEXT_LIMITS.short),
  subheading: optionalText(TEXT_LIMITS.short),
  date: optionalText(40),
  bullets,
});

export const skillGroupSchema = z.object({
  id,
  label: text(TEXT_LIMITS.sectionTitle),
  skills: z.array(text(TEXT_LIMITS.skill)).max(TEXT_LIMITS.skillsPerGroup),
});

const sectionBase = { id, title: text(TEXT_LIMITS.sectionTitle), hidden: z.boolean() };
const entries = <T extends z.ZodType>(item: T) => z.array(item).max(TEXT_LIMITS.entriesPerSection);

export const sectionSchema = z.discriminatedUnion("kind", [
  z.object({ ...sectionBase, kind: z.literal("experience"), items: entries(experienceItemSchema) }),
  z.object({ ...sectionBase, kind: z.literal("education"), items: entries(educationItemSchema) }),
  z.object({ ...sectionBase, kind: z.literal("projects"), items: entries(projectItemSchema) }),
  z.object({ ...sectionBase, kind: z.literal("skills"), groups: z.array(skillGroupSchema).max(TEXT_LIMITS.skillGroups) }),
  z.object({ ...sectionBase, kind: z.literal("certifications"), items: entries(certificationItemSchema) }),
  z.object({ ...sectionBase, kind: z.literal("custom"), items: entries(customItemSchema) }),
]);

export const linkSchema = z.object({
  id,
  label: text(40),
  url: text(TEXT_LIMITS.url),
});

export const basicsSchema = z.object({
  name: text(TEXT_LIMITS.name),
  headline: text(TEXT_LIMITS.headline),
  email: text(TEXT_LIMITS.contact),
  phone: text(40),
  location: text(TEXT_LIMITS.contact),
  links: z.array(linkSchema).max(TEXT_LIMITS.links),
});

export const resumeContentSchema = z.object({
  schema: z.literal(CONTENT_SCHEMA_VERSION),
  basics: basicsSchema,
  summary: optionalText(TEXT_LIMITS.summary),
  sections: z.array(sectionSchema).max(TEXT_LIMITS.sections),
});

export type ResumeContent = z.infer<typeof resumeContentSchema>;
export type ResumeBasics = ResumeContent["basics"];
export type ResumeLink = ResumeBasics["links"][number];
export type Section = ResumeContent["sections"][number];
export type SectionKind = Section["kind"];
export type SectionOf<K extends SectionKind> = Extract<Section, { kind: K }>;
export type ExperienceItem = z.infer<typeof experienceItemSchema>;
export type EducationItem = z.infer<typeof educationItemSchema>;
export type ProjectItem = z.infer<typeof projectItemSchema>;
export type CertificationItem = z.infer<typeof certificationItemSchema>;
export type CustomItem = z.infer<typeof customItemSchema>;
export type SkillGroup = z.infer<typeof skillGroupSchema>;
export type Bullet = z.infer<typeof bulletSchema>;
/** Any entry in a section with `items`. */
export type ResumeItem = ExperienceItem | EducationItem | ProjectItem | CertificationItem | CustomItem;
export type ItemSection = Exclude<Section, { kind: "skills" }>;

// ---------- Design ----------

export const TEMPLATE_KEYS = ["classic", "modern", "compact"] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

/** Accent colours: dark enough on white for body text (WCAG AA), none of them purple. */
export const ACCENTS = {
  pine: { label: "Pine", hex: "#1f5a45" },
  clay: { label: "Clay", hex: "#9a4a2a" },
  ink: { label: "Ink", hex: "#1f2d3d" },
  teal: { label: "Teal", hex: "#13606b" },
  graphite: { label: "Graphite", hex: "#3b3b3b" },
} as const;
export type AccentKey = keyof typeof ACCENTS;

export const FONT_SIZES = ["small", "medium", "large"] as const;
export const SPACINGS = ["tight", "normal", "relaxed"] as const;
export const PAPERS = ["A4", "LETTER"] as const;

export const resumeDesignSchema = z.object({
  accent: z.enum(Object.keys(ACCENTS) as [AccentKey, ...AccentKey[]]),
  fontSize: z.enum(FONT_SIZES),
  spacing: z.enum(SPACINGS),
  paper: z.enum(PAPERS),
});

export type ResumeDesign = z.infer<typeof resumeDesignSchema>;
export type FontSize = ResumeDesign["fontSize"];
export type Spacing = ResumeDesign["spacing"];
export type Paper = ResumeDesign["paper"];

export const templateKeySchema = z.enum(TEMPLATE_KEYS);

export const DEFAULT_DESIGN: ResumeDesign = { accent: "pine", fontSize: "medium", spacing: "normal", paper: "A4" };

/** Letter for the US and Canada, A4 everywhere else. */
export function defaultPaper(locale: string | null | undefined): Paper {
  return locale && /-(US|CA)$/i.test(locale) ? "LETTER" : "A4";
}

// ---------- Reading stored JSON ----------

/** Resume.content as stored, or null when it isn't in the expected shape. */
export function readContent(value: unknown): ResumeContent | null {
  const parsed = resumeContentSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Resume.design as stored, falling back to the defaults for anything unreadable. */
export function readDesign(value: unknown): ResumeDesign {
  const parsed = resumeDesignSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_DESIGN;
}

export function readTemplateKey(value: unknown): TemplateKey {
  const parsed = templateKeySchema.safeParse(value);
  return parsed.success ? parsed.data : "modern";
}

// ---------- Building content ----------

/** A new id for a section, entry, bullet, group or link. */
export function newId() {
  return crypto.randomUUID();
}

export const SECTION_TITLES: Record<SectionKind, string> = {
  experience: "Experience",
  education: "Education",
  projects: "Projects",
  skills: "Skills",
  certifications: "Certifications",
  custom: "Achievements",
};

/** What "Add section" offers, in this order. */
export const SECTION_KINDS: SectionKind[] = ["experience", "education", "projects", "skills", "certifications", "custom"];

export function emptySection(kind: SectionKind, title = SECTION_TITLES[kind]): Section {
  const base = { id: newId(), title, hidden: false };
  return kind === "skills" ? { ...base, kind, groups: [] } : { ...base, kind, items: [] };
}

const userOrigin = () => ({ from: "user" as const, ref: null });

/** A blank entry for a section, for "Add entry". */
export function emptyItem(kind: Exclude<SectionKind, "skills">): ResumeItem {
  const base = { id: newId(), origin: userOrigin(), hidden: false };
  switch (kind) {
    case "experience":
      return { ...base, title: "", company: "", location: null, start: null, end: null, current: false, bullets: [] };
    case "education":
      return { ...base, institution: "", degree: null, field: null, start: null, end: null, grade: null, bullets: [] };
    case "projects":
      return { ...base, name: "", url: null, techStack: [], bullets: [] };
    case "certifications":
      return { ...base, name: "", issuer: null, date: null, url: null };
    case "custom":
      return { ...base, heading: "", subheading: null, date: null, bullets: [] };
  }
}

export function emptyContent(basics: Partial<ResumeBasics> = {}): ResumeContent {
  return {
    schema: CONTENT_SCHEMA_VERSION,
    basics: { name: "", headline: "", email: "", phone: "", location: "", links: [], ...basics },
    summary: null,
    sections: [emptySection("experience"), emptySection("education"), emptySection("skills")],
  };
}

/** Bullets from plain lines, dropping empty ones and keeping the per-entry limit. */
export function bulletsFrom(lines: (string | null | undefined)[]): Bullet[] {
  return lines
    .map((line) => line?.replace(/\s+/g, " ").trim() ?? "")
    .filter(Boolean)
    .slice(0, TEXT_LIMITS.bulletsPerEntry)
    .map((line) => ({ id: newId(), text: line.slice(0, TEXT_LIMITS.bullet) }));
}

/** A copy with every id replaced, for "Duplicate" and tailoring, so ids never repeat across resumes. */
export function withFreshIds(content: ResumeContent): ResumeContent {
  const bulletsCopy = (list: Bullet[]) => list.map((bullet) => ({ ...bullet, id: newId() }));
  return {
    ...content,
    basics: { ...content.basics, links: content.basics.links.map((link) => ({ ...link, id: newId() })) },
    sections: content.sections.map((section): Section => {
      if (section.kind === "skills") {
        return { ...section, id: newId(), groups: section.groups.map((group) => ({ ...group, id: newId() })) };
      }
      const items = section.items.map((item) => ({
        ...item,
        id: newId(),
        ...("bullets" in item ? { bullets: bulletsCopy(item.bullets) } : {}),
      }));
      return { ...section, id: newId(), items } as Section;
    }),
  };
}

// ---------- Reading content ----------

/** Text in square brackets that asks a question, e.g. "[how many users?]": a fact still to fill in. */
export const PLACEHOLDER_PATTERN = /\[[^\]\n]{1,80}\?\]/g;

export function placeholdersIn(value: string | null | undefined): string[] {
  return value ? (value.match(PLACEHOLDER_PATTERN) ?? []) : [];
}

/** Every piece of text in the resume, in reading order, for placeholder counts and the number check. */
export function contentTexts(content: ResumeContent): string[] {
  const { basics } = content;
  const out = [basics.name, basics.headline, basics.email, basics.phone, basics.location, ...basics.links.map((link) => link.url)];
  if (content.summary) out.push(content.summary);
  for (const section of content.sections) {
    out.push(section.title);
    if (section.kind === "skills") {
      for (const group of section.groups) out.push(group.label, ...group.skills);
      continue;
    }
    for (const item of section.items) out.push(...itemTexts(item));
  }
  return out.filter(Boolean);
}

/** The text fields of one entry, headings first, then bullets. */
export function itemTexts(item: ResumeItem): string[] {
  const values: (string | null)[] = [];
  if ("company" in item) values.push(item.title, item.company, item.location);
  else if ("institution" in item) values.push(item.institution, item.degree, item.field, item.grade);
  else if ("techStack" in item) values.push(item.name, item.url, ...item.techStack);
  else if ("issuer" in item) values.push(item.name, item.issuer, item.url);
  else values.push(item.heading, item.subheading, item.date);
  if ("bullets" in item) values.push(...item.bullets.map((bullet) => bullet.text));
  return values.filter((value): value is string => Boolean(value));
}

export function countPlaceholders(content: ResumeContent) {
  return contentTexts(content).reduce((total, value) => total + placeholdersIn(value).length, 0);
}

/** A short name for an entry, for the review cards and the history ("Backend Intern · Razorpay"). */
export function itemLabel(item: ResumeItem): string {
  if ("company" in item) return [item.title, item.company].filter(Boolean).join(" · ") || "New role";
  if ("institution" in item) return [item.degree, item.institution].filter(Boolean).join(" · ") || "New education";
  if ("techStack" in item) return item.name || "New project";
  if ("issuer" in item) return item.name || "New certification";
  return item.heading || "New entry";
}

/** Years of work in the experience sections, for the page-count advice. Overlaps count once per month. */
export function yearsOfExperience(content: ResumeContent, today = new Date()): number {
  const months = new Set<number>();
  const toIndex = (value: string | null) => {
    if (!value) return null;
    const [year, month] = value.split("-").map(Number);
    return year * 12 + ((month || 1) - 1);
  };
  const now = today.getUTCFullYear() * 12 + today.getUTCMonth();
  for (const section of content.sections) {
    if (section.kind !== "experience" || section.hidden) continue;
    for (const item of section.items) {
      if (item.hidden) continue;
      const start = toIndex(item.start);
      const end = item.current ? now : toIndex(item.end);
      if (start === null || end === null || end < start) continue;
      for (let month = start; month <= Math.min(end, now); month += 1) months.add(month);
    }
  }
  return Math.round((months.size / 12) * 10) / 10;
}

/** More than this many pages earns a notice in the preview and loses points in the ATS check. */
export function recommendedPages(content: ResumeContent) {
  return yearsOfExperience(content) < 3 ? 1 : 2;
}

/** JSON with object keys sorted, so the same value always gives the same text (Postgres jsonb reorders keys). */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).filter((key) => record[key] !== undefined).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * A short, stable fingerprint of the content and design (FNV-1a, 53 bits).
 * Not for security: the ATS report stores it so the editor can tell the
 * report is out of date. Works the same in the browser and on the server.
 */
export function contentHash(content: ResumeContent, design: ResumeDesign, templateKey: TemplateKey): string {
  const input = stableStringify([templateKey, design, content]);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** "Jun 2023", "2023", or "" for a stored date. */
export function formatResumeDate(value: string | null): string {
  if (!value) return "";
  const [year, month] = value.split("-");
  if (!month) return year;
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(month) - 1]} ${year}`;
}

/** "Jun 2023 – Present", "2019 – 2023", "2023", or "". */
export function formatDateRange(start: string | null, end: string | null, current = false): string {
  const from = formatResumeDate(start);
  const to = current ? "Present" : formatResumeDate(end);
  if (from && to) return from === to ? from : `${from} – ${to}`;
  return from || to;
}
