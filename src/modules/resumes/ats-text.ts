import type { AtsContentReview } from "@/lib/ai/schemas/resume";

import { ATS_POINTS, problem, scoreKeywords, scoreWriting, words, type KeywordSkill, type ReviewBullet } from "./ats";
import type { AtsAreaResult, AtsReport } from "./types";

/*
 * The public ATS checker's rules (docs/RESUME_BUILDER_PLAN.md § 14.2). A
 * visitor's PDF has no structured content, so these twins of ats.ts's
 * parsingArea and structureArea read only the text extracted from it: contact
 * details by pattern, headings on their own lines, bullets by their marks.
 * Pure and deterministic, like the editor's rules. Keywords and writing are
 * scored by the same code as the editor's.
 */

export type ExtractedPdf = { text: string; pages: number };

/** What the result panel shows: the editor's report without what ties it to a stored resume, out of `max` points. */
export type PublicAtsReport = Pick<AtsReport, "score" | "checkedAt" | "jobLabel" | "areas" | "keywords" | "topFixes"> & {
  /** 100, or less when the writing review was skipped (the score is out of the points checked). */
  max: number;
  /** False when the shared AI cap was reached or the AI is off: the score is rules only. */
  reviewed: boolean;
};

type SectionKind = "summary" | "projects" | "experience" | "education" | "skills" | "certifications" | "other";

/** Words that make a short line a section heading, checked in this order ("Project experience" is projects). */
const HEADING_WORDS: [SectionKind, string[]][] = [
  ["summary", ["summary", "profile", "objective", "about me", "about"]],
  ["projects", ["project"]],
  ["experience", ["experience", "employment", "work history", "internship"]],
  ["education", ["education", "academic", "qualification"]],
  ["skills", ["skill", "technologies", "tech stack", "tools", "competenc"]],
  ["certifications", ["certific", "course", "licen"]],
  [
    "other",
    ["achievement", "award", "language", "interest", "hobb", "extracurricular", "activit", "publication", "volunteer", "responsibilit", "leadership", "honour", "honor", "reference", "declaration", "personal detail", "contact"],
  ],
];

/** Characters that start a bullet line, including the private-use glyphs Word's symbol fonts extract as. */
const BULLET_MARK = /^(?:[•●▪◦‣○■□➢➤►▸✓✔*·]|[-–—](?=\s)|[\uE000-\uF8FF])\s*/u;

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const PHONE_CANDIDATE = /\+?\(?\d[\d\s().-]{7,}\d/g;
const YEAR = /\b(?:19|20)\d{2}\b/g;
const PRESENT = /\b(?:present|current|now|till date|ongoing)\b/i;
const MONTH_DATE = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?,?\s*['’]?\d{2,4}\b/gi;
const NUMERIC_DATE = /\b(?:(?:0?[1-9]|1[0-2])\s*[/.-]\s*(?:19|20)\d{2}|(?:19|20)\d{2}-(?:0[1-9]|1[0-2]))\b/g;
const YEAR_RANGE = /\b(?:19|20)\d{2}\s*(?:[-–—]|to)\s*(?:(?:19|20)\d{2}|present|current|now)\b/gi;

type Line = { text: string; heading: SectionKind | null };

/** A heading's text without the decoration PDFs add: case, a trailing colon, letter-spacing ("E X P E R I E N C E"). */
function headingKey(line: string) {
  let key = line.toLowerCase().replace(/[:|_*#]+/g, " ").replace(/\s+/g, " ").trim();
  if (/^(?:\S )+\S$/.test(key)) key = key.replace(/ /g, "");
  return key;
}

/** The section a line heads, when it's a short line of heading words alone. */
function headingKind(line: string): SectionKind | null {
  const key = headingKey(line);
  // "Tools: Git, Docker" is a label with its value, not a heading.
  if (!key || /\d|@|,/.test(key) || /:\s*\S/.test(line) || key.split(" ").length > 4 || BULLET_MARK.test(line)) return null;
  for (const [kind, list] of HEADING_WORDS) {
    if (list.some((word) => key.includes(word))) return kind;
  }
  return null;
}

/** Every distinct main heading named on one short line: two or more means columns side by side. */
function headingsOnLine(line: string) {
  const key = headingKey(line);
  const found = new Set<SectionKind>();
  if (key.split(" ").length > 6 || /:\s*\S/.test(line)) return found;
  for (const [kind, list] of HEADING_WORDS) {
    if (kind !== "other" && list.some((word) => new RegExp(`\\b${word}`).test(key))) found.add(kind);
  }
  return found;
}

/** A "Skills: Python, SQL" line: no heading of its own, but ATS software reads it as the skills section. */
const SKILLS_LABEL = /^(?:technical |key |core )?skills\s*:/i;

function readLines(text: string): Line[] {
  return text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((line) => ({ text: line, heading: headingKind(line) }));
}

/** The lines under each heading. Lines before the first heading are the "top". */
function sectionsOf(lines: Line[]) {
  const top: string[] = [];
  const sections: { kind: SectionKind; lines: string[] }[] = [];
  for (const line of lines) {
    if (line.heading) sections.push({ kind: line.heading, lines: [] });
    else (sections.at(-1)?.lines ?? top).push(line.text);
  }
  return { top, sections };
}

/**
 * Bullet points under roles and projects, with lines a bullet wrapped onto
 * joined back. A line continues the bullet above when it has no mark of its
 * own and reads on from it (starts in lower case, or the bullet hasn't ended).
 */
function bulletsOf(sections: { kind: SectionKind; lines: string[] }[], anyHeadings: boolean, top: string[]) {
  const described = anyHeadings ? sections.filter((section) => section.kind === "experience" || section.kind === "projects" || section.kind === "other") : [{ kind: "other" as const, lines: top }];
  const bullets: string[] = [];
  for (const section of described) {
    let open: string | null = null;
    for (const line of section.lines) {
      if (BULLET_MARK.test(line)) {
        if (open) bullets.push(open);
        open = line.replace(BULLET_MARK, "").trim();
        continue;
      }
      const continues = open !== null && (/^[a-z0-9(&,]/.test(line) || (!/[.;!?]$/.test(open) && words(line) > 3 && !line.match(YEAR)));
      if (continues) open = `${open} ${line}`;
      else if (open) {
        bullets.push(open);
        open = null;
      }
    }
    if (open) bullets.push(open);
  }
  return bullets.filter((bullet) => words(bullet) > 0);
}

function phoneFound(text: string) {
  for (const match of text.matchAll(PHONE_CANDIDATE)) {
    const candidate = match[0];
    const digits = candidate.replace(/\D/g, "");
    // Date ranges ("2019 - 2021") and years aren't phone numbers.
    if (/^(?:19|20)\d{2}\D+(?:19|20)\d{2}$/.test(candidate.trim())) continue;
    if (digits.length >= 10 && digits.length <= 15) return true;
  }
  return false;
}

/** The name line: the first line, unless that's just "Resume" or "CV". */
function nameLine(lines: Line[]) {
  const first = lines.slice(0, 2).find((line) => !/^(?:resume|curriculum vitae|cv|biodata)$/i.test(line.text));
  return first?.text ?? "";
}

function looksLikeName(line: string) {
  const count = words(line);
  return count >= 2 && count <= 5 && /^[\p{L}][\p{L} .'’-]+$/u.test(line) && !headingKind(line);
}

function parsingArea(lines: Line[], text: string): AtsAreaResult {
  const problems = [];
  let points = 0;

  // Contact details (10): found by pattern, the way an ATS finds them.
  if (EMAIL.test(text)) points += 4;
  else problems.push(problem("No email address was found.", "Put your email in plain text near the top, not inside an image, icon or header."));
  if (phoneFound(text)) points += 3;
  else problems.push(problem("No phone number was found.", "Add your phone number in plain text near the top, with the country code (+91 …)."));
  if (looksLikeName(nameLine(lines))) points += 3;
  else problems.push(problem("The first line doesn’t look like your name.", "Put your full name alone on the first line, in plain text rather than an image or page header."));

  // Standard headings on their own lines (5): Education, Skills, and Experience or Projects.
  const kinds = new Set<SectionKind>();
  for (const line of lines) {
    if (line.heading) kinds.add(line.heading);
    for (const kind of headingsOnLine(line.text)) kinds.add(kind);
    if (SKILLS_LABEL.test(line.text)) kinds.add("skills");
  }
  const expected: { label: string; ok: boolean }[] = [
    { label: "Experience (or Projects, if you’re starting out)", ok: kinds.has("experience") || kinds.has("projects") },
    { label: "Education", ok: kinds.has("education") },
    { label: "Skills", ok: kinds.has("skills") },
  ];
  points += Math.round(5 * (expected.filter((entry) => entry.ok).length / expected.length));
  for (const entry of expected.filter((item) => !item.ok)) {
    problems.push(problem(
      `No “${entry.label.split(" (")[0]}” heading was found.`,
      `Give it its own line with a standard heading such as “${entry.label}”. Creative names like “My journey” aren’t recognised.`,
    ));
  }

  // One date format (4).
  const months = text.match(MONTH_DATE)?.length ?? 0;
  const rest = text.replace(MONTH_DATE, " ");
  const numeric = rest.match(NUMERIC_DATE)?.length ?? 0;
  const yearRanges = rest.replace(NUMERIC_DATE, " ").match(YEAR_RANGE)?.length ?? 0;
  // Years alone ("2018 – 2022", common for a degree) sit fine beside month dates; month names beside numbers don't.
  const formats = [months, numeric].filter(Boolean).length;
  if (!formats && !yearRanges) {
    problems.push(problem("No dates were found.", "Add start and end dates to each role, project and degree, e.g. “Jun 2024 – Present”."));
  } else if (formats > 1) {
    points += 2;
    problems.push(problem("Dates are written in more than one format.", "Use one format everywhere: month and year, like “Jun 2024 – Present”, is clearest."));
  } else points += 4;

  // No columns or tables (6): two headings on one line, or text broken into fragments.
  const sideBySide = lines.some((line) => headingsOnLine(line.text).size >= 2);
  const body = lines.filter((line) => !line.heading);
  const fragments = body.filter((line) => words(line.text) <= 2 && !BULLET_MARK.test(line.text)).length;
  const fragmented = body.length >= 30 && fragments / body.length > 0.5;
  if (sideBySide) {
    problems.push(problem(
      "Two section headings come out on the same line, a sign of columns side by side.",
      "Use a one-column layout. ATS software often reads columns straight across, mixing the two.",
    ));
  } else if (fragmented) {
    points += 3;
    problems.push(problem(
      "Much of the text comes out in short fragments, which usually means tables, columns or text boxes.",
      "Use plain paragraphs and bullets in one column, without tables or text boxes.",
    ));
  } else points += 6;

  return { area: "parsing", label: "Readable by ATS software", points: Math.min(points, ATS_POINTS.parsing), max: ATS_POINTS.parsing, problems, note: null };
}

/** Years of work the Experience section's dates span, for the page count. */
function experienceYears(sections: { kind: SectionKind; lines: string[] }[]) {
  const now = new Date().getFullYear();
  const text = sections.filter((section) => section.kind === "experience").flatMap((section) => section.lines).join("\n");
  const years = (text.match(YEAR) ?? []).map(Number).filter((year) => year <= now + 1);
  if (PRESENT.test(text)) years.push(now);
  return years.length ? Math.max(...years) - Math.min(...years) : 0;
}

function structureArea(input: { pages: number; top: string[]; sections: { kind: SectionKind; lines: string[] }[]; bullets: string[]; name: string }): AtsAreaResult {
  const problems = [];
  let points = 0;

  // Page count (4).
  const recommended = experienceYears(input.sections) < 3 ? 1 : 2;
  if (input.pages <= recommended) points += 4;
  else problems.push(problem(
    `The resume runs to ${input.pages} pages; ${recommended === 1 ? "one page" : "two pages"} suits the experience it shows.`,
    "Cut older and weaker bullets, and anything a recruiter wouldn’t miss.",
  ));

  // Bullets used (4) and their length, 8–30 words (4).
  const { bullets } = input;
  if (bullets.length >= 3) points += 4;
  else if (bullets.length) points += 2;
  if (bullets.length < 3) {
    problems.push(problem(
      bullets.length ? "Only a few bullet points were found under your roles and projects." : "No bullet points were found under your roles and projects.",
      "Describe each role and project in 2–5 bullets. If yours has bullets, they may be drawn shapes software can’t read: use the • character.",
    ));
  }
  const badLength = bullets.filter((bullet) => words(bullet) < 8 || words(bullet) > 30);
  if (bullets.length) points += Math.round(4 * (1 - badLength.length / bullets.length));
  for (const bullet of badLength.slice(0, 4)) {
    const short = words(bullet) < 8;
    const quoted = bullet.split(/\s+/).slice(0, 9).join(" ");
    problems.push(problem(
      short ? `“${quoted}” is very short for a bullet.` : `“${quoted}…” is over 30 words.`,
      short ? "Say what you did, how, and what came of it." : "Split it in two, or cut it to the result that matters most.",
    ));
  }

  // A headline or summary near the top (3).
  const hasSummary = input.sections.some((section) => section.kind === "summary");
  const headline = input.top.some((line) =>
    line !== input.name && words(line) >= 2 && !/\d|@|https?:|www\.|linkedin|github/i.test(line) && !(line.includes(",") && words(line) <= 4),
  );
  if (hasSummary || headline) points += 3;
  else problems.push(problem("There’s no headline or summary at the top.", "Add a one-line headline under your name, such as “Backend developer · Node.js, PostgreSQL”."));

  return { area: "structure", label: "Structure and length", points: Math.min(points, ATS_POINTS.structure), max: ATS_POINTS.structure, problems, note: null };
}

/** The parts of an uploaded resume the checks and the writing review need. */
export function readResumeText(text: string) {
  const lines = readLines(text);
  const { top, sections } = sectionsOf(lines);
  const bullets = bulletsOf(sections, sections.length > 0, top);
  return { lines, top, sections, bullets, name: nameLine(lines) };
}

export type ResumeText = ReturnType<typeof readResumeText>;

/** The bullets the writing review scores, with the ids we send. */
export function reviewBullets(resume: ResumeText, limit: number): ReviewBullet[] {
  return resume.bullets.slice(0, limit).map((text, index) => ({ id: `b${index + 1}`, text, entry: "", at: null }));
}

/**
 * Put a public check together. `skills` is the role's or the job's list, or
 * null with `keywordNote` when there's none. `review` is null when the writing
 * review was skipped: the area shows `writingNote` and the score is out of
 * the points checked.
 */
export function composePublicReport(input: {
  extracted: ExtractedPdf;
  resume: ResumeText;
  bullets: ReviewBullet[];
  skills: KeywordSkill[] | null;
  keywordNote: string;
  jobLabel: string | null;
  review: AtsContentReview | null;
  writingNote: string;
  /** A job or role was asked for, even if its skills couldn't be read: its points don't move to writing. */
  jobAsked: boolean;
  checkedAt: Date;
}): PublicAtsReport {
  const { resume, extracted } = input;
  const keywords = scoreKeywords(extracted.text, input.skills, input.keywordNote);
  const writingMax = ATS_POINTS.content + (input.jobAsked ? 0 : ATS_POINTS.keywords);
  const writing: AtsAreaResult = input.review
    ? scoreWriting(input.bullets, input.review, writingMax)
    : { area: "content", label: "Writing", points: 0, max: 0, problems: [], note: input.writingNote };
  const areas = [parsingArea(resume.lines, extracted.text), structureArea({ ...resume, pages: extracted.pages }), keywords.area, writing];
  const max = areas.reduce((total, area) => total + area.max, 0);
  return {
    score: Math.max(0, Math.min(max, areas.reduce((total, area) => total + area.points, 0))),
    max,
    reviewed: Boolean(input.review),
    checkedAt: input.checkedAt.toISOString(),
    jobLabel: input.jobLabel,
    areas,
    keywords: keywords.keywords,
    topFixes: input.review ? input.review.topFixes.map((fix) => fix.trim()).filter(Boolean).slice(0, 5) : [],
  };
}
