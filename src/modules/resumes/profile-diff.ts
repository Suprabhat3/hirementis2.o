import { normaliseSkillName } from "@/modules/jobs/read";

import { SECTION_TITLES, itemLabel, newId, type ResumeContent, type ResumeItem, type Section, type SectionKind } from "./content";
import { entryText } from "./changes";
import {
  certificationFromProfile,
  educationFromProfile,
  experienceFromProfile,
  naturalKey,
  projectFromProfile,
  uniqueSkills,
  type ProfileFacts,
} from "./from-profile";
import type { ChangeOp, ProfileUpdate, ProfileUpdateList } from "./types";

/*
 * "Update from profile" (docs/RESUME_BUILDER_PLAN.md § 4.6). Pure, code only.
 * Profile rows are recreated on every save, so entries are matched by natural
 * key (company + title + start, institution + degree, name), never by id.
 *
 * An entry whose origin is still "profile" is an unedited copy: when the
 * profile's version differs, it's offered as a change. Once the user (or a
 * kept AI change) edits it, its origin changes and the profile never
 * overwrites it; it's listed under "kept your version" instead.
 */

type EntryKind = Exclude<SectionKind, "skills" | "custom">;

const LABELS: Record<EntryKind, string> = {
  experience: "role",
  education: "education",
  projects: "project",
  certifications: "certification",
};

function keyOf(kind: EntryKind, item: ResumeItem): string | null {
  if (kind === "experience" && "company" in item) return naturalKey.experience(item);
  if (kind === "education" && "institution" in item) return naturalKey.education(item);
  if (kind === "projects" && "techStack" in item) return naturalKey.project(item);
  if (kind === "certifications" && "issuer" in item) return naturalKey.certification(item);
  return null;
}

/** What an entry shows, ignoring ids and origin, so an unchanged profile entry compares equal. */
function comparable(item: ResumeItem) {
  const record: Record<string, unknown> = { ...item };
  delete record.id;
  delete record.origin;
  delete record.hidden;
  if (Array.isArray(record.bullets)) record.bullets = (record.bullets as { text: string }[]).map((bullet) => bullet.text);
  return JSON.stringify(record);
}

/** The profile's entries of one kind, as fresh resume entries. */
function profileEntries(kind: EntryKind, facts: ProfileFacts): ResumeItem[] {
  switch (kind) {
    case "experience":
      return facts.experiences.map(experienceFromProfile);
    case "education":
      return facts.educations.map(educationFromProfile);
    case "projects":
      return facts.projects.map(projectFromProfile);
    case "certifications":
      return facts.certifications.map(certificationFromProfile);
  }
}

/** Everything in the profile that the resume doesn't have yet, or has an older unedited copy of. */
export function profileUpdates(content: ResumeContent, facts: ProfileFacts): ProfileUpdateList {
  const updates: ProfileUpdate[] = [];
  const keptYours: string[] = [];

  for (const kind of ["experience", "education", "projects", "certifications"] as EntryKind[]) {
    const sections = content.sections.filter((section): section is Extract<Section, { kind: EntryKind }> => section.kind === kind);
    const existing = new Map<string, { sectionId: string; item: ResumeItem }>();
    for (const section of sections) {
      for (const item of section.items) {
        const key = keyOf(kind, item);
        if (key && !existing.has(key)) existing.set(key, { sectionId: section.id, item });
      }
    }
    // New entries go into the first section of that kind, or one new section shared by all of them.
    const target = sections[0];
    const newSectionId = newId();

    for (const fresh of profileEntries(kind, facts)) {
      const key = keyOf(kind, fresh);
      if (!key) continue;
      const match = existing.get(key);
      if (!match) {
        const op: ChangeOp = target
          ? { kind: "addItem", sectionId: target.id, item: fresh, toIndex: kind === "experience" ? 0 : null }
          : { kind: "addSection", section: { id: newSectionId, kind, title: SECTION_TITLES[kind], hidden: false, items: [fresh] } as Section, toIndex: null };
        updates.push({ id: newId(), kind: "new-entry", label: `New ${LABELS[kind]}: ${itemLabel(fresh)}`, before: null, after: entryText(fresh), op });
        continue;
      }
      if (comparable(match.item) === comparable({ ...fresh, hidden: match.item.hidden })) continue;
      if (match.item.origin.from !== "profile") {
        keptYours.push(itemLabel(match.item));
        continue;
      }
      updates.push({
        id: newId(),
        kind: "changed-field",
        label: `Updated ${LABELS[kind]}: ${itemLabel(fresh)}`,
        before: entryText(match.item),
        after: entryText(fresh),
        op: { kind: "replaceItem", sectionId: match.sectionId, itemId: match.item.id, item: { ...fresh, id: match.item.id, hidden: match.item.hidden } },
      });
    }
  }

  // New skills: every profile skill not already in a skills group, offered together.
  const have = new Set(
    content.sections.flatMap((section) => (section.kind === "skills" ? section.groups.flatMap((group) => group.skills) : [])).map(normaliseSkillName),
  );
  const newSkills = uniqueSkills(facts.skillNames).filter((name) => !have.has(normaliseSkillName(name)));
  if (newSkills.length) {
    const skillsSection = content.sections.find((section) => section.kind === "skills");
    let op: ChangeOp;
    if (skillsSection?.kind === "skills" && skillsSection.groups.length) {
      const [first, ...rest] = skillsSection.groups;
      op = { kind: "setSkillGroups", sectionId: skillsSection.id, groups: [{ ...first, skills: uniqueSkills([...first.skills, ...newSkills]) }, ...rest] };
    } else if (skillsSection?.kind === "skills") {
      op = { kind: "setSkillGroups", sectionId: skillsSection.id, groups: [{ id: newId(), label: "Skills", skills: newSkills }] };
    } else {
      op = {
        kind: "addSection",
        section: { id: newId(), kind: "skills", title: SECTION_TITLES.skills, hidden: false, groups: [{ id: newId(), label: "Skills", skills: newSkills }] },
        toIndex: null,
      };
    }
    updates.push({
      id: newId(),
      kind: "new-skill",
      label: newSkills.length === 1 ? `New skill: ${newSkills[0]}` : `${newSkills.length} new skills`,
      before: null,
      after: newSkills.join(", "),
      op,
    });
  }

  return { updates, keptYours };
}
