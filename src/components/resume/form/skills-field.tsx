"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { useRef, useState } from "react";

import { Icon } from "@/components/ui/icon";
import { TEXT_LIMITS } from "@/modules/resumes/content";

import { mergeSkills } from "../editor/updates";

/**
 * Skills as chips (DESIGN.md › Skill chips). Typing a comma or pressing Enter
 * adds what's typed; pasting "SQL, Docker, Go" adds all three. Each chip has a
 * labelled remove button. Backspace in an empty box removes the last chip.
 */
export function SkillsField({
  id,
  label,
  skills,
  onSkills,
}: {
  id: string;
  label: string;
  skills: string[];
  onSkills: (skills: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const full = skills.length >= TEXT_LIMITS.skillsPerGroup;

  function commit(text: string) {
    const next = mergeSkills(skills, text);
    if (next.length !== skills.length) onSkills(next);
    setDraft("");
  }

  function remove(index: number) {
    onSkills(skills.filter((_, at) => at !== index));
    inputRef.current?.focus();
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {/* The chips and the box share one pressed well, like one field. */}
      <div className="hm-resume-field flex min-h-11 flex-wrap items-center gap-1.5 rounded-well border border-line-strong bg-ground p-1.5 shadow-clay-press has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-pine">
        {skills.length ? (
          <ul className="contents" aria-label={`${label}: ${skills.length} added`}>
            {skills.map((skill, index) => (
              <li key={`${skill}-${index}`} className="inline-flex max-w-full items-center rounded-chip bg-paper pl-2.5 text-meta font-semibold text-ink shadow-[0_1px_0_rgb(17_36_29/0.08)] forced-colors:border forced-colors:border-[CanvasText]">
                <span className="truncate py-1">{skill}</span>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  aria-label={`Remove ${skill}`}
                  className="ml-0.5 grid size-8 shrink-0 place-items-center rounded-chip text-ink-3 hover:bg-copper-wash hover:text-copper-ink"
                >
                  <Icon icon={Cancel01Icon} size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <input
          ref={inputRef}
          id={id}
          value={draft}
          disabled={full}
          maxLength={TEXT_LIMITS.skill * 4}
          placeholder={full ? "This group is full" : skills.length ? "Add another" : "e.g. SQL, Docker, REST APIs"}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            const value = event.target.value;
            if (value.includes(",")) commit(value);
            else setDraft(value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (draft.trim()) commit(draft);
            } else if (event.key === "Backspace" && !draft && skills.length) {
              event.preventDefault();
              onSkills(skills.slice(0, -1));
            }
          }}
          onBlur={() => {
            if (draft.trim()) commit(draft);
          }}
          className="min-h-8 min-w-[12ch] flex-1 bg-transparent px-1.5 text-ui text-ink outline-none placeholder:text-ink-3"
        />
      </div>
      <p id={`${id}-hint`} className="text-sm text-ink-3">
        Press Enter or type a comma to add a skill.
      </p>
    </div>
  );
}
