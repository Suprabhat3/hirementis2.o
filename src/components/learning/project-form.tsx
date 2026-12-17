"use client";

import { useId, useState, type ReactNode } from "react";

import { TextField } from "@/components/auth/fields";
import { submitProject } from "@/modules/learning/actions";
import type { GradeFeedback } from "@/modules/learning/types";

import { WrittenForm } from "./written-form";

export function ProjectForm({ taskId, brief, checklist, lastGrade, canSubmit }: {
  taskId: string;
  brief: ReactNode;
  checklist: string[];
  lastGrade: Extract<GradeFeedback, { kind: "ai" }> | null;
  canSubmit: boolean;
}) {
  const [checked, setChecked] = useState<boolean[]>([]);
  const [link, setLink] = useState("");
  const linkId = useId();

  return (
    <WrittenForm brief={brief} action={submitProject.bind(null, taskId)} lastGrade={lastGrade} canSubmit={canSubmit} writeUp>
      {checklist.length ? (
        <fieldset className="flex min-w-0 flex-col gap-1">
          <legend className="field-label mb-1">Project checklist · {checked.filter(Boolean).length} of {checklist.length}</legend>
          {checklist.map((item, index) => (
            <label key={index} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-well bg-paper-tint px-3 py-2 wrap-anywhere text-ink-2 has-checked:bg-mint-wash has-checked:text-pine-ink">
              <input
                type="checkbox"
                name="checklist"
                value={String(index)}
                checked={Boolean(checked[index])}
                onChange={(event) => {
                  const value = event.target.checked;
                  setChecked((previous) => {
                    const next = [...previous];
                    next[index] = value;
                    return next;
                  });
                }}
                className="size-4 shrink-0"
              />
              <span className="min-w-0">{item}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      <TextField
        id={linkId}
        name="link"
        type="url"
        pattern="[Hh][Tt][Tt][Pp][Ss]://.+"
        label="Repository or demo link (optional)"
        hint="Use an HTTPS link."
        value={link}
        onChange={(event) => setLink(event.target.value)}
      />
    </WrittenForm>
  );
}
