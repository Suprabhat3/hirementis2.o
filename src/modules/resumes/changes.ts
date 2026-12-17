import type { RawChange, RawChangeSet, RawEntry } from "@/lib/ai/schemas/resume";

import {
  SECTION_TITLES,
  TEXT_LIMITS,
  itemLabel,
  newId,
  placeholdersIn,
  resumeDateSchema,
  type Bullet,
  type ItemSection,
  type Origin,
  type ResumeContent,
  type ResumeItem,
  type Section,
  type SectionKind,
  type SkillGroup,
} from "./content";
import { displayUrl, uniqueSkills } from "./from-profile";
import type { ChangeOp, EnhanceScope, ItemTextField, ReviewChange, TextTarget } from "./types";

/*
 * Checking, describing and applying changes to resume content
 * (docs/RESUME_BUILDER_PLAN.md § 4.3 and § 5). Pure, so the editor applies kept
 * changes in the browser with the same code the server checked them with.
 */

// ---------- Applying ----------

/** Fields that may be null on their entry type; an empty value there is stored as null. */
const NULLABLE_FIELDS = new Set<ItemTextField>(["location", "degree", "field", "grade", "url", "issuer", "subheading", "date"]);

/** Which text fields each kind of entry has. */
const ITEM_FIELDS: Record<Exclude<SectionKind, "skills">, ItemTextField[]> = {
  experience: ["title", "company", "location"],
  education: ["institution", "degree", "field", "grade"],
  projects: ["name", "url"],
  certifications: ["name", "issuer", "url"],
  custom: ["heading", "subheading", "date"],
};

const findSection = (content: ResumeContent, sectionId: string) => content.sections.find((section) => section.id === sectionId);

function findItemSection(content: ResumeContent, sectionId: string): ItemSection | undefined {
  const section = findSection(content, sectionId);
  return section && section.kind !== "skills" ? section : undefined;
}

function findItem(content: ResumeContent, sectionId: string, itemId: string) {
  const section = findItemSection(content, sectionId);
  const item = section?.items.find((entry) => entry.id === itemId);
  return section && item ? { section, item } : null;
}

const clamp = (index: number, length: number) => Math.max(0, Math.min(length, Math.round(index)));

function moveInList<T>(list: T[], from: number, to: number) {
  if (from < 0) return;
  const [moved] = list.splice(from, 1);
  list.splice(clamp(to, list.length), 0, moved);
}

/** True when an entry has the shape of the section's kind, so a stray entry never lands in the wrong section. */
export function itemFitsSection(kind: Exclude<SectionKind, "skills">, item: ResumeItem) {
  switch (kind) {
    case "experience":
      return "company" in item;
    case "education":
      return "institution" in item;
    case "projects":
      return "techStack" in item;
    case "certifications":
      return "issuer" in item;
    case "custom":
      return "heading" in item;
  }
}

/** An entry the AI rewrote is no longer a straight copy of the profile, so "Update from profile" leaves it alone. */
function markChanged(item: ResumeItem, origin: Origin) {
  if (item.origin.from === "profile") item.origin = { from: origin, ref: null };
}

/**
 * Apply changes in order to a copy of the content. A change whose target is
 * gone (removed by an earlier change, or by an edit made while the review was
 * open) is skipped rather than failing the rest.
 * `editedBy` says what an edited profile entry's origin becomes: "ai" for kept
 * AI changes, "user" for the user's own edits.
 */
export function applyOps(content: ResumeContent, ops: ChangeOp[], editedBy: Origin = "ai"): ResumeContent {
  const next = structuredClone(content);
  for (const op of ops) applyOp(next, op, editedBy);
  return next;
}

function applyOp(content: ResumeContent, op: ChangeOp, editedBy: Origin) {
  switch (op.kind) {
    case "setText":
      return setText(content, op.target, op.text, editedBy);
    case "setTechStack": {
      const found = findItem(content, op.sectionId, op.itemId);
      if (found && "techStack" in found.item) {
        found.item.techStack = uniqueSkills(op.list);
        markChanged(found.item, editedBy);
      }
      return;
    }
    case "setSkillGroups": {
      const section = findSection(content, op.sectionId);
      if (section?.kind === "skills") section.groups = structuredClone(op.groups).slice(0, TEXT_LIMITS.skillGroups);
      return;
    }
    case "addBullet": {
      const found = findItem(content, op.sectionId, op.itemId);
      if (!found || !("bullets" in found.item) || found.item.bullets.length >= TEXT_LIMITS.bulletsPerEntry) return;
      const bullets = found.item.bullets;
      const after = op.afterBulletId ? bullets.findIndex((bullet) => bullet.id === op.afterBulletId) : -1;
      bullets.splice(after >= 0 ? after + 1 : bullets.length, 0, { ...op.bullet });
      markChanged(found.item, editedBy);
      return;
    }
    case "removeBullet": {
      const found = findItem(content, op.sectionId, op.itemId);
      if (!found || !("bullets" in found.item)) return;
      found.item.bullets = found.item.bullets.filter((bullet) => bullet.id !== op.bulletId);
      markChanged(found.item, editedBy);
      return;
    }
    case "moveBullet": {
      const found = findItem(content, op.sectionId, op.itemId);
      if (!found || !("bullets" in found.item)) return;
      moveInList(found.item.bullets, found.item.bullets.findIndex((bullet) => bullet.id === op.bulletId), op.toIndex);
      return;
    }
    case "addItem": {
      const section = findItemSection(content, op.sectionId);
      if (!section || section.items.length >= TEXT_LIMITS.entriesPerSection || !itemFitsSection(section.kind, op.item)) return;
      if (section.items.some((item) => item.id === op.item.id)) return;
      const items = section.items as ResumeItem[];
      items.splice(op.toIndex === null ? items.length : clamp(op.toIndex, items.length), 0, structuredClone(op.item));
      return;
    }
    case "removeItem": {
      const section = findItemSection(content, op.sectionId);
      if (section) section.items = (section.items as ResumeItem[]).filter((item) => item.id !== op.itemId) as typeof section.items;
      return;
    }
    case "moveItem": {
      const section = findItemSection(content, op.sectionId);
      if (section) moveInList(section.items as ResumeItem[], section.items.findIndex((item) => item.id === op.itemId), op.toIndex);
      return;
    }
    case "replaceItem": {
      const section = findItemSection(content, op.sectionId);
      if (!section || !itemFitsSection(section.kind, op.item)) return;
      const index = section.items.findIndex((item) => item.id === op.itemId);
      if (index >= 0) (section.items as ResumeItem[])[index] = { ...structuredClone(op.item), id: op.itemId };
      return;
    }
    case "addSection": {
      // Several separate changes can each add an entry to the same new section
      // (e.g. two new roles when the resume has no Experience yet). They share
      // the section's id: the first creates it, the rest add to it.
      const existing = findSection(content, op.section.id);
      if (existing) {
        if (existing.kind === "skills" && op.section.kind === "skills") {
          existing.groups = mergeGroups(existing.groups, op.section.groups);
        } else if (existing.kind !== "skills" && op.section.kind === existing.kind) {
          for (const item of op.section.items) {
            applyOp(content, { kind: "addItem", sectionId: existing.id, item, toIndex: null }, editedBy);
          }
        }
        return;
      }
      if (content.sections.length >= TEXT_LIMITS.sections) return;
      const at = op.toIndex === null ? content.sections.length : clamp(op.toIndex, content.sections.length);
      content.sections.splice(at, 0, structuredClone(op.section));
      return;
    }
    case "moveSection":
      moveInList(content.sections, content.sections.findIndex((section) => section.id === op.sectionId), op.toIndex);
      return;
  }
}

function setText(content: ResumeContent, target: TextTarget, text: string, editedBy: Origin) {
  const value = text.replace(/\s+/g, " ").trim();
  switch (target.kind) {
    case "headline":
      content.basics.headline = value.slice(0, TEXT_LIMITS.headline);
      return;
    case "summary":
      content.summary = text.trim().slice(0, TEXT_LIMITS.summary) || null;
      return;
    case "sectionTitle": {
      const section = findSection(content, target.sectionId);
      if (section && value) section.title = value.slice(0, TEXT_LIMITS.sectionTitle);
      return;
    }
    case "itemField": {
      const found = findItem(content, target.sectionId, target.itemId);
      if (!found || !(target.field in found.item)) return;
      const record = found.item as unknown as Record<string, string | null>;
      const max = target.field === "url" ? TEXT_LIMITS.url : TEXT_LIMITS.short;
      record[target.field] = value ? value.slice(0, max) : NULLABLE_FIELDS.has(target.field) ? null : "";
      markChanged(found.item, editedBy);
      return;
    }
    case "bullet": {
      const found = findItem(content, target.sectionId, target.itemId);
      if (!found || !("bullets" in found.item)) return;
      const bullet = found.item.bullets.find((entry) => entry.id === target.bulletId);
      if (!bullet) return;
      if (value) bullet.text = value.slice(0, TEXT_LIMITS.bullet);
      else found.item.bullets = found.item.bullets.filter((entry) => entry.id !== target.bulletId);
      markChanged(found.item, editedBy);
      return;
    }
  }
}

function mergeGroups(current: SkillGroup[], added: SkillGroup[]) {
  const groups = structuredClone(current);
  for (const group of added) {
    const same = groups.find((entry) => entry.label.trim().toLowerCase() === group.label.trim().toLowerCase());
    if (same) same.skills = uniqueSkills([...same.skills, ...group.skills]);
    else if (groups.length < TEXT_LIMITS.skillGroups) groups.push(structuredClone(group));
  }
  return groups;
}

/**
 * Apply the review cards the user kept. For an editable card, the `after`
 * text (which the user may have changed) replaces the AI's text.
 */
export function applyReviewChanges(content: ResumeContent, kept: ReviewChange[]): ResumeContent {
  const ops = kept.map((change): ChangeOp => {
    if (!change.editable || change.after === null) return change.op;
    if (change.op.kind === "setText") return { ...change.op, text: change.after };
    if (change.op.kind === "addBullet") return { ...change.op, bullet: { ...change.op.bullet, text: change.after } };
    return change.op;
  });
  return applyOps(content, ops, "ai");
}

/** Add skills to the first skills group, making a Skills section when there's none. Skills already there are skipped. */
export function addSkills(content: ResumeContent, names: string[]): ResumeContent {
  const next = structuredClone(content);
  const section = next.sections.find((entry) => entry.kind === "skills");
  if (section?.kind === "skills") {
    if (section.groups.length) section.groups[0].skills = uniqueSkills([...section.groups[0].skills, ...names]);
    else section.groups = [{ id: newId(), label: "Skills", skills: uniqueSkills(names) }];
    return next;
  }
  if (next.sections.length >= TEXT_LIMITS.sections) return next;
  next.sections.push({
    id: newId(),
    kind: "skills",
    title: SECTION_TITLES.skills,
    hidden: false,
    groups: [{ id: newId(), label: "Skills", skills: uniqueSkills(names) }],
  });
  return next;
}

// ---------- Describing ----------

/** "Experience › Backend Intern · Razorpay › bullet 2", for the review cards. */
export function describeTarget(content: ResumeContent, target: TextTarget): string {
  switch (target.kind) {
    case "headline":
      return "Headline";
    case "summary":
      return "Summary";
    case "sectionTitle":
      return `${findSection(content, target.sectionId)?.title ?? "Section"} › heading`;
    case "itemField":
    case "bullet": {
      const found = findItem(content, target.sectionId, target.itemId);
      if (!found) return "Entry";
      const where = `${found.section.title} › ${itemLabel(found.item)}`;
      if (target.kind === "itemField") return `${where} › ${FIELD_LABELS[target.field]}`;
      const index = "bullets" in found.item ? found.item.bullets.findIndex((bullet) => bullet.id === target.bulletId) : -1;
      return `${where} › bullet ${index + 1}`;
    }
  }
}

const FIELD_LABELS: Record<ItemTextField, string> = {
  title: "job title",
  company: "company",
  location: "location",
  institution: "school",
  degree: "degree",
  field: "field of study",
  grade: "grade",
  name: "name",
  url: "link",
  issuer: "issuer",
  heading: "heading",
  subheading: "subheading",
  date: "date",
};

/** Read the text a target points at, or null when it's gone. */
export function readTarget(content: ResumeContent, target: TextTarget): string | null {
  switch (target.kind) {
    case "headline":
      return content.basics.headline;
    case "summary":
      return content.summary ?? "";
    case "sectionTitle":
      return findSection(content, target.sectionId)?.title ?? null;
    case "itemField": {
      const found = findItem(content, target.sectionId, target.itemId);
      if (!found || !(target.field in found.item)) return null;
      return (found.item as unknown as Record<string, string | null>)[target.field] ?? "";
    }
    case "bullet": {
      const found = findItem(content, target.sectionId, target.itemId);
      if (!found || !("bullets" in found.item)) return null;
      return found.item.bullets.find((bullet) => bullet.id === target.bulletId)?.text ?? null;
    }
  }
}

/** An entry as text for a review card: its heading line, then its bullets. */
export function entryText(item: ResumeItem): string {
  const lines = [itemLabel(item)];
  if ("techStack" in item && item.techStack.length) lines.push(item.techStack.join(", "));
  if ("bullets" in item) lines.push(...item.bullets.map((bullet) => `• ${bullet.text}`));
  return lines.join("\n");
}

const groupsText = (groups: SkillGroup[]) => groups.map((group) => `${group.label}: ${group.skills.join(", ")}`).join("\n");

// ---------- The number check (§ 5.3) ----------

/** Numbers, with an optional currency before and a unit after: ₹1.2 cr, $5k, 40%, 3x, 2,000, 1.5M. */
const NUMBER_PATTERN = /(?:[₹$€£]\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|x\b|k\b|m\b|bn\b|b\b|cr\b|crore\b|crores\b|lakh\b|lakhs\b|lac\b|l\b|million\b|billion\b|thousand\b)?/gi;

const UNIT_SCALE: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  million: 1e6,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
  l: 1e5,
  lac: 1e5,
  lakh: 1e5,
  lakhs: 1e5,
  cr: 1e7,
  crore: 1e7,
  crores: 1e7,
};

/**
 * A number's value for comparison: "2,000", "2k" and "2000" are the same;
 * "40%" and "40" are kept apart from "40x". Years ("2023") compare as written.
 */
function numberKeys(raw: string): string[] {
  const match = /^([₹$€£]?)\s?(\d[\d,]*(?:\.\d+)?)\s?([a-z%]*)$/i.exec(raw.trim());
  if (!match) return [];
  const value = Number(match[2].replace(/,/g, ""));
  if (!Number.isFinite(value)) return [];
  const unit = match[3].toLowerCase();
  if (unit === "%") return [`${value}%`];
  if (unit === "x") return [`${value}x`];
  const scaled = UNIT_SCALE[unit] ? value * UNIT_SCALE[unit] : value;
  // A bare "40" in the sources also covers "40%" or "40x" written from it, so plain values are matched on their own.
  return [String(Math.round(scaled * 1000) / 1000)];
}

function numbersIn(text: string): { raw: string; keys: string[] }[] {
  return (text.match(NUMBER_PATTERN) ?? [])
    .map((raw) => raw.trim())
    .filter((raw) => /\d/.test(raw))
    .map((raw) => ({ raw, keys: numberKeys(raw) }));
}

/**
 * Numbers in an AI's text that don't appear in the call's sources (the user's
 * prompt, the content we sent, the profile facts). A source number counts in
 * any form: "40" in the sources covers "40%" and "40x", and "2,000" covers "2k".
 * Numbers inside placeholders ("[how many users?]") never count.
 */
export function flagNewNumbers(text: string, sources: string[]): string[] {
  const known = new Set<string>();
  for (const source of sources) {
    for (const found of numbersIn(source)) {
      for (const key of found.keys) {
        known.add(key);
        known.add(key.replace(/[%x]$/, ""));
      }
    }
  }
  const withoutPlaceholders = text.replace(/\[[^\]\n]*\]/g, " ");
  const flagged: string[] = [];
  for (const found of numbersIn(withoutPlaceholders)) {
    const isKnown = found.keys.some((key) => known.has(key) || known.has(key.replace(/[%x]$/, "")));
    // Single digits ("2 interns", "3 bullets") are left alone: too common to be worth a flag, and rarely the damaging kind.
    const trivial = /^\d$/.test(found.raw);
    if (!isKnown && !trivial && !flagged.includes(found.raw)) flagged.push(found.raw);
  }
  return flagged;
}

// ---------- Checking the AI's change set ----------

export type ChangeContext = {
  /** The content the AI was given (ids are checked against it). */
  content: ResumeContent;
  scope: EnhanceScope;
  /** Texts the AI was given, for the number check. */
  sources: string[];
  /** Origin given to new entries. */
  origin: { from: Origin; ref: string | null };
  /** Only these ops are accepted (addProjectFromTask allows just adding a project). */
  allowedOps?: RawChange["op"][];
  /** Only sections of these kinds can be added. */
  allowedSectionKinds?: SectionKind[];
};

export type NormalisedChangeSet = {
  changes: ReviewChange[];
  questions: string[];
  note: string | null;
  /** How many raw changes were dropped as invalid. */
  invalid: number;
};

const clean = (value: string | null | undefined, max: number) => {
  const text = value?.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
};

/** Text the AI gave: null when empty, or when longer than the limit (we don't silently cut a sentence the user will read). */
const fits = (value: string | null | undefined, max: number) => {
  const text = value?.replace(/\s+/g, " ").trim();
  return text && text.length <= max ? text : null;
};

const validDate = (value: string | null) => (value && resumeDateSchema.safeParse(value.trim()).success ? value.trim() : null);

/** Which sections and entries a scope lets the AI touch. */
function scopeAllows(scope: EnhanceScope, sectionId: string | null, itemId: string | null) {
  switch (scope.kind) {
    case "resume":
      return true;
    case "summary":
      return sectionId === null;
    case "section":
      return sectionId === scope.sectionId;
    case "item":
      return sectionId === scope.sectionId && itemId === scope.itemId;
  }
}

const RAW_TO_ITEM_FIELD: Partial<Record<NonNullable<RawChange["field"]>, ItemTextField>> = {
  title: "title",
  company: "company",
  location: "location",
  institution: "institution",
  degree: "degree",
  field: "field",
  grade: "grade",
  name: "name",
  url: "url",
  issuer: "issuer",
  heading: "heading",
  subheading: "subheading",
  date: "date",
};

/** A raw entry from the AI as an entry of the section's kind, or null when it lacks what that kind needs. */
export function entryFromRaw(kind: Exclude<SectionKind, "skills">, raw: RawEntry, origin: { from: Origin; ref: string | null }): ResumeItem | null {
  const base = { id: newId(), origin: { ...origin }, hidden: false };
  const bullets: Bullet[] = (raw.bullets ?? [])
    .map((text) => fits(text, TEXT_LIMITS.bullet))
    .filter((text): text is string => Boolean(text))
    .slice(0, TEXT_LIMITS.bulletsPerEntry)
    .map((text) => ({ id: newId(), text }));
  const short = (value: string | null) => clean(value, TEXT_LIMITS.short);
  switch (kind) {
    case "experience": {
      const title = short(raw.title);
      const company = short(raw.company);
      if (!title || !company) return null;
      const current = Boolean(raw.current);
      return { ...base, title, company, location: short(raw.location), start: validDate(raw.start), end: current ? null : validDate(raw.end), current, bullets };
    }
    case "education": {
      const institution = short(raw.institution);
      if (!institution) return null;
      return { ...base, institution, degree: short(raw.degree), field: short(raw.field), start: validDate(raw.start), end: validDate(raw.end), grade: short(raw.grade), bullets };
    }
    case "projects": {
      const name = short(raw.name);
      if (!name) return null;
      const url = clean(raw.url, TEXT_LIMITS.url);
      return { ...base, name, url: url ? displayUrl(url) : null, techStack: uniqueSkills(raw.techStack ?? []), bullets };
    }
    case "certifications": {
      const name = short(raw.name);
      if (!name) return null;
      const url = clean(raw.url, TEXT_LIMITS.url);
      return { ...base, name, issuer: short(raw.issuer), date: validDate(raw.date), url: url ? displayUrl(url) : null };
    }
    case "custom": {
      const heading = short(raw.heading);
      if (!heading) return null;
      return { ...base, heading, subheading: short(raw.subheading), date: clean(raw.date, 40), bullets };
    }
  }
}

function groupsFromRaw(raw: RawChange["groups"]): SkillGroup[] | null {
  if (!raw) return null;
  const groups = raw
    .map((group) => ({ id: newId(), label: clean(group.label, TEXT_LIMITS.sectionTitle) ?? "Skills", skills: uniqueSkills(group.skills) }))
    .filter((group) => group.skills.length)
    .slice(0, TEXT_LIMITS.skillGroups);
  return groups.length ? groups : null;
}

/**
 * Check a raw change set against the content it was made for and turn it
 * into review cards. Invalid changes (unknown ids, outside the scope, text
 * over the limits, missing fields) are dropped and counted in `invalid`; the
 * caller decides whether that means a retry.
 */
export function normaliseChangeSet(raw: RawChangeSet, context: ChangeContext): NormalisedChangeSet {
  const changes: ReviewChange[] = [];
  let invalid = 0;
  // New sections the AI adds get one id per kind, so later add_entry changes can't target them, but repeats merge.
  for (const change of raw.changes) {
    const card = normaliseChange(change, context);
    if (card === "noop") continue;
    if (card) changes.push(card);
    else invalid += 1;
  }
  const questions = raw.questions.map((question) => clean(question, 200)).filter((question): question is string => Boolean(question)).slice(0, 3);
  return { changes, questions, note: clean(raw.note, 600), invalid };
}

function normaliseChange(change: RawChange, context: ChangeContext): ReviewChange | "noop" | null {
  const { content, scope } = context;
  if (context.allowedOps && !context.allowedOps.includes(change.op)) return null;
  const reason = clean(change.reason, 200) ?? "Suggested by the AI.";
  const card = (op: ChangeOp, where: string, before: string | null, after: string | null, editable: boolean): ReviewChange => ({
    id: newId(),
    where,
    before,
    after,
    reason,
    checkNumbers: after ? flagNewNumbers(after, context.sources) : [],
    placeholders: after ? placeholdersIn(after) : [],
    editable,
    op,
  });

  const sectionId = change.sectionId;
  const itemId = change.itemId;

  switch (change.op) {
    case "set_text": {
      const target = textTarget(change, content);
      if (!target) return null;
      const targetSection = "sectionId" in target ? target.sectionId : null;
      const targetItem = "itemId" in target ? target.itemId : null;
      if (!scopeAllows(scope, targetSection, targetItem)) return null;
      const max = maxFor(target);
      const text = target.kind === "summary" ? change.text?.trim().slice(0, max + 1) ?? "" : fits(change.text, max);
      if (!text || text.length > max) return null;
      const before = readTarget(content, target);
      if (before === null) return null;
      if (before.trim() === text.trim()) return "noop";
      return card({ kind: "setText", target, text }, describeTarget(content, target), before || null, text, true);
    }
    case "add_bullet": {
      if (!sectionId || !itemId || !scopeAllows(scope, sectionId, itemId)) return null;
      const found = findItem(content, sectionId, itemId);
      if (!found || !("bullets" in found.item)) return null;
      if (change.bulletId && !found.item.bullets.some((bullet) => bullet.id === change.bulletId)) return null;
      const text = fits(change.text, TEXT_LIMITS.bullet);
      if (!text) return null;
      const bullet = { id: newId(), text };
      return card(
        { kind: "addBullet", sectionId, itemId, afterBulletId: change.bulletId, bullet },
        `${found.section.title} › ${itemLabel(found.item)} › new bullet`,
        null,
        text,
        true,
      );
    }
    case "remove_bullet":
    case "move_bullet": {
      if (!sectionId || !itemId || !change.bulletId || !scopeAllows(scope, sectionId, itemId)) return null;
      const found = findItem(content, sectionId, itemId);
      if (!found || !("bullets" in found.item)) return null;
      const index = found.item.bullets.findIndex((bullet) => bullet.id === change.bulletId);
      if (index < 0) return null;
      const where = describeTarget(content, { kind: "bullet", sectionId, itemId, bulletId: change.bulletId });
      const text = found.item.bullets[index].text;
      if (change.op === "remove_bullet") {
        return card({ kind: "removeBullet", sectionId, itemId, bulletId: change.bulletId }, where, text, null, false);
      }
      if (change.toIndex === null) return null;
      const toIndex = clamp(change.toIndex, found.item.bullets.length - 1);
      if (toIndex === index) return "noop";
      return card({ kind: "moveBullet", sectionId, itemId, bulletId: change.bulletId, toIndex }, where, text, `Moved to position ${toIndex + 1}: ${text}`, false);
    }
    case "add_entry": {
      if (!sectionId || !change.entry || !scopeAllows(scope, sectionId, null)) return null;
      if (scope.kind === "item") return null;
      const section = findItemSection(content, sectionId);
      if (!section) return null;
      const item = entryFromRaw(section.kind, change.entry, context.origin);
      if (!item) return null;
      const toIndex = change.toIndex === null ? null : clamp(change.toIndex, section.items.length);
      return card({ kind: "addItem", sectionId, item, toIndex }, `${section.title} › new entry`, null, entryText(item), false);
    }
    case "remove_entry":
    case "move_entry": {
      if (!sectionId || !itemId || scope.kind === "item" || !scopeAllows(scope, sectionId, null)) return null;
      const section = findItemSection(content, sectionId);
      const index = section ? section.items.findIndex((item) => item.id === itemId) : -1;
      if (!section || index < 0) return null;
      const item = section.items[index];
      const where = `${section.title} › ${itemLabel(item)}`;
      if (change.op === "remove_entry") return card({ kind: "removeItem", sectionId, itemId }, where, entryText(item), null, false);
      if (change.toIndex === null) return null;
      const toIndex = clamp(change.toIndex, section.items.length - 1);
      if (toIndex === index) return "noop";
      return card({ kind: "moveItem", sectionId, itemId, toIndex }, where, `Position ${index + 1}`, `Moved to position ${toIndex + 1}`, false);
    }
    case "set_tech_stack": {
      if (!sectionId || !itemId || !change.list || !scopeAllows(scope, sectionId, itemId)) return null;
      const found = findItem(content, sectionId, itemId);
      if (!found || !("techStack" in found.item)) return null;
      const list = uniqueSkills(change.list);
      if (list.join("|") === found.item.techStack.join("|")) return "noop";
      return card(
        { kind: "setTechStack", sectionId, itemId, list },
        `${found.section.title} › ${itemLabel(found.item)} › tools`,
        found.item.techStack.join(", ") || null,
        list.join(", "),
        false,
      );
    }
    case "set_skill_groups": {
      if (!sectionId || scope.kind === "item" || !scopeAllows(scope, sectionId, null)) return null;
      const section = findSection(content, sectionId);
      const groups = groupsFromRaw(change.groups);
      if (section?.kind !== "skills" || !groups) return null;
      // Keep the existing ids where the label is unchanged, so later edits still line up.
      for (const group of groups) {
        const same = section.groups.find((entry) => entry.label.toLowerCase() === group.label.toLowerCase());
        if (same) group.id = same.id;
      }
      const before = groupsText(section.groups);
      const after = groupsText(groups);
      if (before === after) return "noop";
      return card({ kind: "setSkillGroups", sectionId, groups }, `${section.title}`, before || null, after, false);
    }
    case "add_section": {
      if (scope.kind !== "resume" || !change.sectionKind) return null;
      const kind = change.sectionKind;
      if (context.allowedSectionKinds && !context.allowedSectionKinds.includes(kind)) return null;
      const title = clean(change.sectionTitle, TEXT_LIMITS.sectionTitle) ?? SECTION_TITLES[kind];
      const toIndex = change.toIndex === null ? null : clamp(change.toIndex, content.sections.length);
      if (kind === "skills") {
        const groups = groupsFromRaw(change.groups);
        if (!groups) return null;
        const section: Section = { id: newSectionId(context, kind), kind, title, hidden: false, groups };
        return card({ kind: "addSection", section, toIndex }, `New section › ${title}`, null, groupsText(groups), false);
      }
      if (!change.entry) return null;
      const item = entryFromRaw(kind, change.entry, context.origin);
      if (!item) return null;
      const section = { id: newSectionId(context, kind), kind, title, hidden: false, items: [item] } as Section;
      return card({ kind: "addSection", section, toIndex }, `New section › ${title}`, null, entryText(item), false);
    }
    case "move_section": {
      if (scope.kind !== "resume" || !sectionId || change.toIndex === null) return null;
      const index = content.sections.findIndex((section) => section.id === sectionId);
      if (index < 0) return null;
      const toIndex = clamp(change.toIndex, content.sections.length - 1);
      if (toIndex === index) return "noop";
      const title = content.sections[index].title;
      return card({ kind: "moveSection", sectionId, toIndex }, `${title} section`, `Position ${index + 1}`, `Moved to position ${toIndex + 1}`, false);
    }
  }
}

/** One id per new section kind within a change set, so several entries for the same missing section land together. */
const newSectionIds = new WeakMap<ChangeContext, Map<SectionKind, string>>();
function newSectionId(context: ChangeContext, kind: SectionKind) {
  let ids = newSectionIds.get(context);
  if (!ids) newSectionIds.set(context, (ids = new Map()));
  if (!ids.has(kind)) ids.set(kind, newId());
  return ids.get(kind)!;
}

function textTarget(change: RawChange, content: ResumeContent): TextTarget | null {
  const { field, sectionId, itemId, bulletId } = change;
  if (field === "headline") return { kind: "headline" };
  if (field === "summary") return { kind: "summary" };
  if (!sectionId || !findSection(content, sectionId)) return null;
  if (field === "sectionTitle") return { kind: "sectionTitle", sectionId };
  if (!itemId) return null;
  const found = findItem(content, sectionId, itemId);
  if (!found) return null;
  if (field === "bullet") {
    if (!bulletId || !("bullets" in found.item) || !found.item.bullets.some((bullet) => bullet.id === bulletId)) return null;
    return { kind: "bullet", sectionId, itemId, bulletId };
  }
  const itemField = field ? RAW_TO_ITEM_FIELD[field] : undefined;
  if (!itemField || !ITEM_FIELDS[found.section.kind].includes(itemField)) return null;
  return { kind: "itemField", sectionId, itemId, field: itemField };
}

function maxFor(target: TextTarget) {
  switch (target.kind) {
    case "headline":
      return TEXT_LIMITS.headline;
    case "summary":
      return TEXT_LIMITS.summary;
    case "sectionTitle":
      return TEXT_LIMITS.sectionTitle;
    case "bullet":
      return TEXT_LIMITS.bullet;
    case "itemField":
      return target.field === "url" ? TEXT_LIMITS.url : target.field === "date" ? 40 : TEXT_LIMITS.short;
  }
}

/** The part of the content a scope covers, as the AI sees it: compact, with ids. */
export function scopeContent(content: ResumeContent, scope: EnhanceScope): unknown {
  switch (scope.kind) {
    case "resume":
      return content;
    case "summary":
      return { headline: content.basics.headline, summary: content.summary };
    case "section":
      return findSection(content, scope.sectionId) ?? null;
    case "item": {
      const found = findItem(content, scope.sectionId, scope.itemId);
      return found ? { sectionId: found.section.id, sectionKind: found.section.kind, sectionTitle: found.section.title, entry: found.item } : null;
    }
  }
}
