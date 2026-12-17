import { normaliseSkillName } from "@/modules/jobs/read";

import type { ResumeContent } from "./content";
import type { ProjectSuggestion, SkillSuggestion } from "./types";

/**
 * The suggestions not already on this resume (docs/RESUME_BUILDER_PLAN.md
 * § 4.5): projects matched by the task id in an entry's origin, skills by
 * normalised name against every skills group and project tool list. Pure, so
 * the editor can re-filter as the user adds things.
 */
export function filterSuggestions(
  suggestions: { projects: ProjectSuggestion[]; skills: SkillSuggestion[] },
  content: ResumeContent,
): { projects: ProjectSuggestion[]; skills: SkillSuggestion[] } {
  const taskRefs = new Set<string>();
  const skillKeys = new Set<string>();
  for (const section of content.sections) {
    if (section.kind === "skills") {
      for (const group of section.groups) for (const skill of group.skills) skillKeys.add(normaliseSkillName(skill));
      continue;
    }
    for (const item of section.items) {
      if (item.origin.from === "task" && item.origin.ref) taskRefs.add(item.origin.ref);
      if ("techStack" in item) for (const skill of item.techStack) skillKeys.add(normaliseSkillName(skill));
    }
  }
  return {
    projects: suggestions.projects.filter((project) => !taskRefs.has(project.taskId)),
    skills: suggestions.skills.filter((skill) => !skillKeys.has(normaliseSkillName(skill.name))),
  };
}
