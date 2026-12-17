import type { AtsContentReview } from "@/lib/ai/schemas/resume";
import type { ParsedJob } from "@/lib/ai/schemas/job";
import { normaliseSkillName } from "@/modules/jobs/read";

import {
  contentHash,
  countPlaceholders,
  itemLabel,
  recommendedPages,
  type ResumeContent,
  type ResumeItem,
} from "./content";
import type { AtsAreaResult, AtsLocation, AtsProblem, AtsReport } from "./types";
import type { VersionSnapshot } from "./versions";

/*
 * The ATS check's scoring (docs/RESUME_BUILDER_PLAN.md § 7). Pure and
 * deterministic: the same resume always gets the same rule score. The AI's
 * writing review comes in as data and is scored here too.
 *
 * Points: parsing 25, structure 15, keywords 30 (only with a job; otherwise
 * those points move to content), content 30.
 */

export const ATS_POINTS = { parsing: 25, structure: 15, keywords: 30, content: 30 } as const;

/** Headings ATS software looks for, by section kind. A heading is fine when it contains one of these words. */
const STANDARD_HEADINGS: Record<string, string[]> = {
  experience: ["experience", "employment", "work history", "internship"],
  education: ["education", "academic"],
  projects: ["project"],
  skills: ["skill", "technologies", "tools"],
  certifications: ["certification", "certificate", "licen", "course"],
};

const at = (sectionId: string | null, itemId: string | null = null, bulletId: string | null = null): AtsLocation => ({ sectionId, itemId, bulletId });

export const problem = (message: string, fix: string, location: AtsLocation | null = null, aiPrompt: string | null = null): AtsProblem => ({
  message,
  fix,
  at: location,
  aiPrompt,
});

/** Text squashed for searching: lower case, single spaces, normalised like skill names. */
export const squash = (value: string) => ` ${normaliseSkillName(value)} `;

export const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

type VisibleEntry = { sectionId: string; sectionTitle: string; kind: string; item: ResumeItem };

function visibleEntries(content: ResumeContent): VisibleEntry[] {
  return content.sections.flatMap((section) =>
    section.hidden || section.kind === "skills"
      ? []
      : section.items.filter((item) => !item.hidden).map((item) => ({ sectionId: section.id, sectionTitle: section.title, kind: section.kind, item })),
  );
}

/** Whether a skill appears in text, matching "Node.js" with "NodeJS" and a skill's first words ("SQL" in "SQL query tuning"). */
export function textHasSkill(haystack: string, skill: string) {
  const key = normaliseSkillName(skill);
  if (!key) return false;
  return haystack.includes(` ${key} `);
}

function parsingArea(content: ResumeContent, extracted: { text: string }): AtsAreaResult {
  const text = squash(extracted.text);
  const raw = extracted.text.toLowerCase();
  const problems: AtsProblem[] = [];
  let points = 0;
  const { basics } = content;

  // Contact details (10): found in the extracted text, the way an ATS reads them.
  const nameFound = basics.name.trim() && text.includes(squash(basics.name));
  if (nameFound) points += 4;
  else problems.push(problem(basics.name.trim() ? "Your name couldn’t be read from the PDF." : "There’s no name at the top.", "Add your full name in Basics.", at(null)));
  const emailFound = basics.email.trim() && raw.includes(basics.email.trim().toLowerCase());
  if (emailFound) points += 3;
  else problems.push(problem("No email address was found.", "Add an email address in Basics so recruiters can reach you.", at(null)));
  const phoneDigits = basics.phone.replace(/\D/g, "");
  const phoneFound = phoneDigits.length >= 7 && extracted.text.replace(/\D/g, "").includes(phoneDigits);
  if (phoneFound) points += 3;
  else problems.push(problem("No phone number was found.", "Add a phone number in Basics, with the country code.", at(null)));

  // Standard headings (5).
  const sections = content.sections.filter((section) => !section.hidden);
  const odd = sections.filter((section) => {
    const standard = STANDARD_HEADINGS[section.kind];
    return standard && !standard.some((word) => section.title.toLowerCase().includes(word));
  });
  points += sections.length ? Math.round(5 * (1 - odd.length / sections.length)) : 0;
  for (const section of odd) {
    problems.push(problem(
      `“${section.title}” isn’t a heading ATS software looks for.`,
      `Rename it to a standard heading such as “${section.kind === "experience" ? "Experience" : section.kind === "education" ? "Education" : section.kind === "projects" ? "Projects" : section.kind === "skills" ? "Skills" : "Certifications"}”.`,
      at(section.id),
    ));
  }

  // One date format, and dates on every role (4).
  const entries = visibleEntries(content);
  const dates = entries.flatMap(({ item }) => {
    if ("start" in item) return [item.start, item.end].filter((value): value is string => Boolean(value));
    if ("issuer" in item && item.date) return [item.date];
    return [];
  });
  const withMonth = dates.filter((value) => value.includes("-")).length;
  const mixed = withMonth > 0 && withMonth < dates.length;
  const undatedRoles = entries.filter(({ kind, item }) => kind === "experience" && "start" in item && !item.start);
  let datePoints = 4;
  if (mixed) {
    datePoints -= 2;
    problems.push(problem("Some dates have a month and some only a year.", "Use the same format everywhere: month and year is clearest.", null));
  }
  if (undatedRoles.length) {
    datePoints -= 2;
    for (const { sectionId, item } of undatedRoles.slice(0, 3)) {
      problems.push(problem(`“${itemLabel(item)}” has no start date.`, "Add when you started (month and year).", at(sectionId, item.id)));
    }
  }
  points += Math.max(0, datePoints);

  // Reading order (3): the headings come out of the PDF in the order they're shown.
  let last = -1;
  let inOrder = true;
  for (const section of sections) {
    const index = raw.indexOf(section.title.toLowerCase(), last + 1);
    if (index < 0 || index < last) {
      inOrder = false;
      break;
    }
    last = index;
  }
  if (inOrder) points += 3;
  else problems.push(problem("The text doesn’t read in the order it’s shown.", "Keep the resume to one column with plain headings (all templates here do this); check headings aren’t empty.", null));

  // Placeholders (3).
  const placeholders = countPlaceholders(content);
  if (!placeholders) points += 3;
  else problems.push(problem(
    `${placeholders} ${placeholders === 1 ? "placeholder is" : "placeholders are"} still in the resume, like “[how many users?]”.`,
    "Fill in each one with the real fact, or remove it.",
    null,
  ));

  return { area: "parsing", label: "Readable by ATS software", points: Math.min(points, ATS_POINTS.parsing), max: ATS_POINTS.parsing, problems, note: null };
}

function structureArea(content: ResumeContent, pages: number): AtsAreaResult {
  const problems: AtsProblem[] = [];
  let points = 0;

  // Page count (4).
  const recommended = recommendedPages(content);
  if (pages <= recommended) points += 4;
  else problems.push(problem(
    `The resume runs to ${pages} pages; ${recommended === 1 ? "one page" : "two pages"} suits your experience.`,
    "Use Fit to one page, or cut older and weaker bullets.",
    null,
  ));

  // Bullet length, 8–30 words (4).
  const entries = visibleEntries(content);
  const bullets = entries.flatMap(({ sectionId, item }) => ("bullets" in item ? item.bullets.map((bullet) => ({ sectionId, item, bullet })) : []));
  const badLength = bullets.filter(({ bullet }) => {
    const count = words(bullet.text);
    return count < 8 || count > 30;
  });
  points += bullets.length ? Math.round(4 * (1 - badLength.length / bullets.length)) : 0;
  for (const { sectionId, item, bullet } of badLength.slice(0, 5)) {
    const short = words(bullet.text) < 8;
    problems.push(problem(
      short ? `A bullet in “${itemLabel(item)}” is very short.` : `A bullet in “${itemLabel(item)}” is over 30 words.`,
      short ? "Say what you did, how, and what came of it." : "Split it in two or cut it to the result that matters most.",
      at(sectionId, item.id, bullet.id),
      short ? "Expand this bullet: what I did, how, and the result." : "Shorten this bullet to under 30 words, keeping the result.",
    ));
  }
  if (!bullets.length) problems.push(problem("There are no bullets under your roles or projects.", "Add 2–5 bullets to each role and project.", null));

  // 2–6 bullets per role and project (4).
  const described = entries.filter(({ kind }) => kind === "experience" || kind === "projects");
  const badCount = described.filter(({ item }) => "bullets" in item && (item.bullets.length < 2 || item.bullets.length > 6));
  points += described.length ? Math.round(4 * (1 - badCount.length / described.length)) : 0;
  for (const { sectionId, item } of badCount.slice(0, 4)) {
    const few = "bullets" in item && item.bullets.length < 2;
    problems.push(problem(
      few ? `“${itemLabel(item)}” has fewer than 2 bullets.` : `“${itemLabel(item)}” has more than 6 bullets.`,
      few ? "Add what you did and what came of it." : "Keep the 4–6 strongest.",
      at(sectionId, item.id),
      few ? "Add bullets for this entry from what I tell you." : null,
    ));
  }

  // A summary or headline (3).
  if (content.summary?.trim() || content.basics.headline.trim()) points += 3;
  else problems.push(problem("There’s no headline or summary.", "Add a one-line headline such as “Backend engineer” so the role is clear at a glance.", at(null), "Write a headline and a two-line summary from my resume."));

  return { area: "structure", label: "Structure and length", points: Math.min(points, ATS_POINTS.structure), max: ATS_POINTS.structure, problems, note: null };
}

/** A skill to look for: from a parsed job, or a fixed role list with other spellings in `also`. */
export type KeywordSkill = { name: string; importance: "CORE" | "REQUIRED" | "PREFERRED"; also?: string[] };

/**
 * Keyword points: the core and required skills carry 26 of the 30 (all 30
 * when there are no nice-to-haves), the nice-to-haves the rest. `skills` null
 * means no job was given: the area is skipped with `skippedNote`.
 */
export function scoreKeywords(
  text: string,
  skills: KeywordSkill[] | null,
  skippedNote = "Add a job description to check keywords.",
): { area: AtsAreaResult; keywords: AtsReport["keywords"] } {
  if (!skills) {
    return {
      area: { area: "keywords", label: "Keywords for the job", points: 0, max: 0, problems: [], note: skippedNote },
      keywords: null,
    };
  }
  const haystack = squash(text);
  const keywords = skills.map((skill) => ({
    skill: skill.name,
    importance: skill.importance,
    found: [skill.name, ...(skill.also ?? [])].some((name) => textHasSkill(haystack, name)),
  }));
  const musts = keywords.filter((keyword) => keyword.importance !== "PREFERRED");
  const preferred = keywords.filter((keyword) => keyword.importance === "PREFERRED");
  const mustMax = preferred.length ? 26 : ATS_POINTS.keywords;
  const prefMax = ATS_POINTS.keywords - mustMax;
  const mustPoints = musts.length ? mustMax * (musts.filter((keyword) => keyword.found).length / musts.length) : mustMax;
  const prefPoints = preferred.length ? prefMax * (preferred.filter((keyword) => keyword.found).length / preferred.length) : 0;
  const missing = musts.filter((keyword) => !keyword.found);
  const problems = missing.slice(0, 6).map((keyword) => problem(
    `“${keyword.skill}” is ${keyword.importance === "CORE" ? "core to" : "required for"} this job but isn’t on your resume.`,
    "If you’ve used it, say where: in a bullet or your skills. If you haven’t, don’t add it.",
    null,
  ));
  return {
    area: { area: "keywords", label: "Keywords for the job", points: Math.round(mustPoints + prefPoints), max: ATS_POINTS.keywords, problems, note: null },
    keywords,
  };
}

function keywordsArea(text: string, job: ParsedJob | null) {
  return scoreKeywords(text, job ? job.skills : null);
}

/**
 * The rule-based areas of an ATS check: parsing, structure and keywords.
 * `extracted` is the text of the rendered PDF, read the way an ATS reads it.
 */
export function ruleChecks(input: {
  snapshot: VersionSnapshot;
  extracted: { text: string; pages: number };
  job: ParsedJob | null;
}): { areas: AtsAreaResult[]; keywords: AtsReport["keywords"] } {
  const { content } = input.snapshot;
  const keywords = keywordsArea(input.extracted.text, input.job);
  return {
    areas: [parsingArea(content, input.extracted), structureArea(content, input.extracted.pages), keywords.area],
    keywords: keywords.keywords,
  };
}

/** Every visible bullet with its location, for the AI's writing review. */
export function bulletsForReview(content: ResumeContent) {
  return visibleEntries(content).flatMap(({ sectionId, item }) =>
    "bullets" in item ? item.bullets.map((bullet) => ({ id: bullet.id, text: bullet.text, sectionId, itemId: item.id, entry: itemLabel(item) })) : [],
  );
}

/** A bullet the writing review scores, with where it is in the editor (null for an uploaded PDF). */
export type ReviewBullet = { id: string; text: string; entry: string; at: AtsLocation | null };

/**
 * Score the AI's writing review. Bullets it skipped count as middling, so a
 * partial answer can't inflate the score. Without editor locations there's
 * nothing to point at or rewrite in place, so problems carry no AI prompt.
 */
export function scoreWriting(bullets: ReviewBullet[], review: AtsContentReview, max: number, emptyPrompt: string | null = null): AtsAreaResult {
  const problems: AtsProblem[] = [];
  if (!bullets.length) {
    return {
      area: "content",
      label: "Writing",
      points: 0,
      max,
      problems: [problem("There’s no writing to review yet.", "Add 2–5 bullets to each role and project: what you did, how, and the result.", null, emptyPrompt)],
      note: null,
    };
  }
  const scores = new Map(review.bullets.map((entry) => [entry.bulletId, entry]));
  const clampScore = (value: number) => Math.max(0, Math.min(2, Math.round(value)));
  let total = 0;
  for (const bullet of bullets) {
    const scored = scores.get(bullet.id);
    total += scored ? (clampScore(scored.action) + clampScore(scored.impact) + clampScore(scored.clarity)) / 6 : 0.5;
    if (scored?.weak && scored.problem) {
      problems.push(problem(
        bullet.at ? `${bullet.entry}: ${scored.problem}` : `“${shorten(bullet.text)}”: ${scored.problem}`,
        scored.fix ?? "Rewrite it as what you did, how, and the result.",
        bullet.at,
        bullet.at ? `Rewrite this bullet: “${bullet.text}”. ${scored.fix ?? ""}`.trim() : null,
      ));
    }
  }
  if (review.summaryProblem) {
    problems.push(problem(
      `Summary: ${review.summaryProblem}`,
      "Keep it to two lines on what you do and what you’re best at.",
      bullets[0]?.at ? at(null) : null,
      bullets[0]?.at ? "Rewrite my summary in two lines." : null,
    ));
  }
  return { area: "content", label: "Writing", points: Math.round(max * (total / bullets.length)), max, problems: problems.slice(0, 12), note: null };
}

/** A bullet quoted in a problem, cut to its first words. */
function shorten(text: string, wordCount = 9) {
  const list = text.trim().split(/\s+/);
  return list.length > wordCount ? `${list.slice(0, wordCount).join(" ")}…` : list.join(" ");
}

/** Score the AI's writing review of a resume built in the editor. */
export function contentArea(content: ResumeContent, review: AtsContentReview, max: number): AtsAreaResult {
  const bullets = bulletsForReview(content).map((bullet) => ({ id: bullet.id, text: bullet.text, entry: bullet.entry, at: at(bullet.sectionId, bullet.itemId, bullet.id) }));
  return scoreWriting(bullets, review, max, "Write bullets for my experience from what I tell you.");
}

/** Put the areas together into the stored report. Without a job, the keyword points move to content. */
export function composeReport(input: {
  snapshot: VersionSnapshot;
  rules: ReturnType<typeof ruleChecks>;
  review: AtsContentReview;
  job: { id: string; label: string } | null;
  checkedAt: Date;
}): AtsReport {
  const contentMax = ATS_POINTS.content + (input.job ? 0 : ATS_POINTS.keywords);
  const content = contentArea(input.snapshot.content, input.review, contentMax);
  const areas = [...input.rules.areas, content];
  const score = Math.max(0, Math.min(100, areas.reduce((total, area) => total + area.points, 0)));
  return {
    version: 1,
    hash: contentHash(input.snapshot.content, input.snapshot.design, input.snapshot.templateKey),
    checkedAt: input.checkedAt.toISOString(),
    jobDescriptionId: input.job?.id ?? null,
    jobLabel: input.job?.label ?? null,
    score,
    areas,
    keywords: input.rules.keywords,
    topFixes: input.review.topFixes.map((fix) => fix.trim()).filter(Boolean).slice(0, 5),
  };
}

/** Resume.ats as stored, or null when it's missing or in an older shape. */
export function readAtsReport(value: unknown): AtsReport | null {
  if (!value || typeof value !== "object") return null;
  const report = value as Partial<AtsReport>;
  return report.version === 1 && typeof report.score === "number" && Array.isArray(report.areas) && typeof report.hash === "string"
    ? (report as AtsReport)
    : null;
}
