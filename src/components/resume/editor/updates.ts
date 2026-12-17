import {
  TEXT_LIMITS,
  emptyItem,
  emptySection,
  newId,
  type Bullet,
  type ItemSection,
  type ResumeBasics,
  type ResumeContent,
  type ResumeItem,
  type Section,
  type SectionKind,
  type SkillGroup,
} from "@/modules/resumes/content";

/*
 * Pure, immutable edits to resume content, one per form action. The editor
 * runs each through its undo stack, so none of these touch anything else.
 */

/** A copy of `list` with the element at `index` moved by `delta` places. Out-of-range moves return the list unchanged. */
export function moveIn<T>(list: T[], index: number, delta: number): T[] {
  const to = index + delta;
  if (index < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(index, 1);
  next.splice(to, 0, moved);
  return next;
}

export function setBasics(content: ResumeContent, patch: Partial<ResumeBasics>): ResumeContent {
  return { ...content, basics: { ...content.basics, ...patch } };
}

export function setSummary(content: ResumeContent, summary: string): ResumeContent {
  return { ...content, summary: summary === "" ? null : summary };
}

export function mapSection(content: ResumeContent, sectionId: string, fn: (section: Section) => Section): ResumeContent {
  return { ...content, sections: content.sections.map((section) => (section.id === sectionId ? fn(section) : section)) };
}

export function addSection(content: ResumeContent, kind: SectionKind): { content: ResumeContent; sectionId: string } {
  const section = emptySection(kind);
  return { content: { ...content, sections: [...content.sections, section] }, sectionId: section.id };
}

export function removeSection(content: ResumeContent, sectionId: string): ResumeContent {
  return { ...content, sections: content.sections.filter((section) => section.id !== sectionId) };
}

export function moveSection(content: ResumeContent, sectionId: string, delta: number): ResumeContent {
  const index = content.sections.findIndex((section) => section.id === sectionId);
  return { ...content, sections: moveIn(content.sections, index, delta) };
}

/** Apply `fn` to one entry of an item section. Skills sections have no entries and are left alone. */
export function mapItem(
  content: ResumeContent,
  sectionId: string,
  itemId: string,
  fn: (item: ResumeItem) => ResumeItem,
): ResumeContent {
  return mapSection(content, sectionId, (section) => {
    if (section.kind === "skills") return section;
    const items = (section.items as ResumeItem[]).map((item) => (item.id === itemId ? fn(item) : item));
    return { ...section, items } as Section;
  });
}

function mapItems(content: ResumeContent, sectionId: string, fn: (items: ResumeItem[]) => ResumeItem[]): ResumeContent {
  return mapSection(content, sectionId, (section) => {
    if (section.kind === "skills") return section;
    return { ...section, items: fn(section.items as ResumeItem[]) } as Section;
  });
}

export function addItem(content: ResumeContent, sectionId: string): { content: ResumeContent; itemId: string | null } {
  const section = content.sections.find((entry) => entry.id === sectionId);
  if (!section || section.kind === "skills" || section.items.length >= TEXT_LIMITS.entriesPerSection) {
    return { content, itemId: null };
  }
  const item = emptyItem(section.kind);
  return { content: mapItems(content, sectionId, (items) => [...items, item]), itemId: item.id };
}

export function removeItem(content: ResumeContent, sectionId: string, itemId: string): ResumeContent {
  return mapItems(content, sectionId, (items) => items.filter((item) => item.id !== itemId));
}

export function moveItem(content: ResumeContent, sectionId: string, itemId: string, delta: number): ResumeContent {
  return mapItems(content, sectionId, (items) => moveIn(items, items.findIndex((item) => item.id === itemId), delta));
}

/**
 * An entry the user edits is theirs now, so "Update from profile" won't
 * overwrite it (profile-diff only touches entries still marked "profile").
 * `ref` stays, so a roadmap project is still recognised by the suggestions.
 */
function markEdited(before: ResumeItem, next: ResumeItem): ResumeItem {
  const from = before.origin.from;
  return from === "profile" || from === "task" ? { ...next, origin: { from: "user", ref: before.origin.ref } } : next;
}

/** Set one field of an entry. The caller picks a field that exists on that kind of entry. */
export function setItemField(
  content: ResumeContent,
  sectionId: string,
  itemId: string,
  patch: Partial<Record<string, unknown>>,
): ResumeContent {
  return mapItem(content, sectionId, itemId, (item) => {
    return markEdited(item, { ...item, ...patch } as ResumeItem);
  });
}

function mapBullets(content: ResumeContent, sectionId: string, itemId: string, fn: (bullets: Bullet[]) => Bullet[]): ResumeContent {
  return mapItem(content, sectionId, itemId, (item) => {
    if (!("bullets" in item)) return item;
    return markEdited(item, { ...item, bullets: fn(item.bullets) } as ResumeItem);
  });
}

export function addBullet(content: ResumeContent, sectionId: string, itemId: string, text = ""): { content: ResumeContent; bulletId: string } {
  const bullet = { id: newId(), text };
  return {
    content: mapBullets(content, sectionId, itemId, (bullets) =>
      bullets.length >= TEXT_LIMITS.bulletsPerEntry ? bullets : [...bullets, bullet]),
    bulletId: bullet.id,
  };
}

export function setBullet(content: ResumeContent, sectionId: string, itemId: string, bulletId: string, text: string): ResumeContent {
  return mapBullets(content, sectionId, itemId, (bullets) => bullets.map((bullet) => (bullet.id === bulletId ? { ...bullet, text } : bullet)));
}

export function removeBullet(content: ResumeContent, sectionId: string, itemId: string, bulletId: string): ResumeContent {
  return mapBullets(content, sectionId, itemId, (bullets) => bullets.filter((bullet) => bullet.id !== bulletId));
}

export function moveBullet(content: ResumeContent, sectionId: string, itemId: string, bulletId: string, delta: number): ResumeContent {
  return mapBullets(content, sectionId, itemId, (bullets) => moveIn(bullets, bullets.findIndex((bullet) => bullet.id === bulletId), delta));
}

function mapGroups(content: ResumeContent, sectionId: string, fn: (groups: SkillGroup[]) => SkillGroup[]): ResumeContent {
  return mapSection(content, sectionId, (section) => (section.kind === "skills" ? { ...section, groups: fn(section.groups) } : section));
}

export function addGroup(content: ResumeContent, sectionId: string): { content: ResumeContent; groupId: string } {
  const group = { id: newId(), label: "", skills: [] };
  return {
    content: mapGroups(content, sectionId, (groups) => (groups.length >= TEXT_LIMITS.skillGroups ? groups : [...groups, group])),
    groupId: group.id,
  };
}

export function setGroup(content: ResumeContent, sectionId: string, groupId: string, patch: Partial<SkillGroup>): ResumeContent {
  return mapGroups(content, sectionId, (groups) => groups.map((group) => (group.id === groupId ? { ...group, ...patch } : group)));
}

export function removeGroup(content: ResumeContent, sectionId: string, groupId: string): ResumeContent {
  return mapGroups(content, sectionId, (groups) => groups.filter((group) => group.id !== groupId));
}

export function moveGroup(content: ResumeContent, sectionId: string, groupId: string, delta: number): ResumeContent {
  return mapGroups(content, sectionId, (groups) => moveIn(groups, groups.findIndex((group) => group.id === groupId), delta));
}

/** Split typed text into skills on commas, dropping blanks and ones already in the list (case ignored). */
export function mergeSkills(existing: string[], typed: string, max: number = TEXT_LIMITS.skillsPerGroup): string[] {
  const seen = new Set(existing.map((skill) => skill.toLowerCase()));
  const next = [...existing];
  for (const part of typed.split(",")) {
    const skill = part.replace(/\s+/g, " ").trim().slice(0, TEXT_LIMITS.skill);
    if (!skill || seen.has(skill.toLowerCase()) || next.length >= max) continue;
    seen.add(skill.toLowerCase());
    next.push(skill);
  }
  return next;
}

export function isItemSection(section: Section): section is ItemSection {
  return section.kind !== "skills";
}

/** The DOM id of a form field, so the ATS panel can scroll to it. Matches the ids the form renders. */
export function fieldId(sectionId: string | null, itemId?: string | null, bulletId?: string | null) {
  return ["field", sectionId ?? "basics", itemId, bulletId].filter(Boolean).join("-");
}
