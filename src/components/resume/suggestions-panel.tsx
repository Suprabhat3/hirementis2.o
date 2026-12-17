"use client";

import { Add01Icon, ArrowDown01Icon, Link01Icon } from "@hugeicons/core-free-icons";
import { useId } from "react";

import { Icon } from "@/components/ui/icon";
import type { ProjectSuggestion, SkillSuggestion, UsageCount } from "@/modules/resumes/types";

import { FLAT_BUTTON, Spinner, usageText } from "./panel-parts";

const LIMIT_MESSAGE = "You’ve used today’s AI edits. Try again tomorrow.";

/**
 * "Suggestions from HireMentis" (docs/RESUME_BUILDER_PLAN.md § 4.5): roadmap
 * projects whose review passed, and skills the user has shown. Suggested,
 * never added on their own. Adding a project writes it with the AI and goes
 * through review; adding a skill is plain code. Renders nothing when there
 * is nothing left to suggest.
 */
export function SuggestionsPanel({
  projects,
  skills,
  busyTaskId,
  usage,
  onAddProject,
  onAddSkills,
}: {
  projects: ProjectSuggestion[];
  skills: SkillSuggestion[];
  busyTaskId: string | null;
  usage: UsageCount;
  onAddProject: (taskId: string) => void;
  onAddSkills: (names: string[]) => void;
}) {
  const projectsId = useId();
  const skillsId = useId();
  const total = projects.length + skills.length;
  if (!total) return null;
  const spent = usage.used >= usage.limit;

  return (
    <details className="group rounded-well bg-paper-tint ring-1 ring-line">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-well px-4 hover:bg-mint-wash/40 [&::-webkit-details-marker]:hidden">
        <span className="font-bold text-ink">
          Suggestions from HireMentis <span className="font-semibold text-ink-3 tabular-nums">({total})</span>
        </span>
        <Icon icon={ArrowDown01Icon} size={18} className="text-ink-2 transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="flex flex-col gap-5 px-4 pt-1 pb-4">
        <p className="text-meta leading-snug text-ink-2">
          Things you’ve done on your roadmap that belong on a resume. Nothing is added until you choose it.
        </p>

        {projects.length ? (
          <section aria-labelledby={projectsId}>
            <h3 id={projectsId} className="text-ui font-bold text-ink">
              Projects you finished
            </h3>
            <ul className="mt-2 divide-y divide-line">
              {projects.map((project) => {
                const busy = busyTaskId === project.taskId;
                return (
                  <li key={project.taskId} className="flex flex-col gap-1 py-3 first:pt-1">
                    <p className="font-semibold wrap-anywhere text-ink">{project.title}</p>
                    <p className="text-meta text-ink-3">Built during your HireMentis roadmap</p>
                    {project.link ? (
                      <a href={project.link} target="_blank" rel="noreferrer noopener" className="quiet-link inline-flex min-h-11 items-center gap-1.5 self-start text-meta wrap-anywhere">
                        <Icon icon={Link01Icon} size={16} aria-hidden="true" />
                        {project.link.replace(/^https:\/\//, "")}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    ) : null}
                    <button
                      type="button"
                      className={`${FLAT_BUTTON} -ml-3 self-start`}
                      disabled={spent || (busyTaskId !== null && !busy)}
                      aria-busy={busy || undefined}
                      title={spent ? usageText(usage, "AI edits", LIMIT_MESSAGE) : undefined}
                      onClick={() => {
                        if (!busy) onAddProject(project.taskId);
                      }}
                    >
                      {busy ? <Spinner /> : <Icon icon={Add01Icon} size={18} aria-hidden="true" />}
                      {busy ? "Writing it up…" : "Add to resume"}
                      <span className="sr-only">: {project.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-meta text-ink-3">{spent ? LIMIT_MESSAGE : "The AI writes it from your submission. Each one uses 1 AI edit."}</p>
          </section>
        ) : null}

        {skills.length ? (
          <section aria-labelledby={skillsId}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id={skillsId} className="text-ui font-bold text-ink">
                Skills you’ve shown
              </h3>
              {skills.length > 1 ? (
                <button type="button" className={`${FLAT_BUTTON} -mr-3`} onClick={() => onAddSkills(skills.map((skill) => skill.name))}>
                  Add all {skills.length}
                </button>
              ) : null}
            </div>
            <p className="mt-0.5 text-meta text-ink-3">Proven in your tasks or interviews.</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {skills.map((skill) => (
                <li key={skill.name}>
                  <button
                    type="button"
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-chip border border-dashed border-line-strong bg-paper px-3 text-meta font-semibold text-ink transition-colors hover:border-pine hover:bg-mint-wash hover:text-pine-ink"
                    onClick={() => onAddSkills([skill.name])}
                  >
                    <Icon icon={Add01Icon} size={16} aria-hidden="true" />
                    <span className="sr-only">Add </span>
                    {skill.name}
                    <span className="font-medium text-ink-3 tabular-nums">· level {Math.round(skill.level * 10) / 10}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </details>
  );
}
