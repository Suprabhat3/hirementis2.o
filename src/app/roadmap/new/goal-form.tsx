"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { AlertCircleIcon, Tick02Icon } from "@hugeicons/core-free-icons";

import { FormNotice, SubmitButton, TextField } from "@/components/auth/fields";
import { RoleCombobox } from "@/components/onboarding/role-combobox";
import { Icon } from "@/components/ui/icon";
import { UnsavedChangesGuard } from "@/components/ui/unsaved-changes";
import { saveGoal } from "@/modules/goals/actions";
import { HOURS_PER_WEEK } from "@/modules/goals/schemas";
import { saveJobGoal } from "@/modules/jobs/actions";
import { JOB_TEXT } from "@/modules/jobs/schemas";

type Defaults = {
  targetRole: string;
  /** The pasted job description, for source "job". */
  rawText: string;
  hoursPerWeek: number | null;
  /** YYYY-MM-DD, or "" for no date. */
  targetDate: string;
  notes: string;
};

const FIELD_ORDER = ["targetRole", "rawText", "hoursPerWeek", "targetDate", "notes"] as const;

/**
 * The goal behind a roadmap: a role in their words (`source` "role", saveGoal)
 * or a pasted job description ("job", saveJobGoal, IMPLEMENTATION_PLAN.md
 * § 5.11). Saving updates the active goal while it has no roadmap yet, then
 * moves on to the quick check. `dateRange` comes from the server so the date
 * field renders the same on both sides.
 */
export function GoalForm({
  source,
  defaults,
  dateRange,
}: {
  source: "role" | "job";
  defaults: Defaults;
  dateRange: { min: string; max: string };
}) {
  // Controlled, so a failed save keeps what they typed.
  const [values, setValues] = useState(defaults);
  const [state, action, pending] = useActionState(source === "job" ? saveJobGoal : saveGoal, null);
  const errors = state?.errors ?? {};
  const formRef = useRef<HTMLFormElement>(null);
  const fields = FIELD_ORDER.filter((key) => key !== (source === "job" ? "targetRole" : "rawText"));
  const dirty = fields.some((key) => (values[key] ?? "") !== (defaults[key] ?? ""));

  // After a failed save, move focus to the first field that needs fixing.
  useEffect(() => {
    const found = state?.errors ?? {};
    const first = FIELD_ORDER.find((key) => found[key]);
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }, [state]);

  const set = <K extends keyof Defaults>(key: K, value: Defaults[K]) => setValues((current) => ({ ...current, [key]: value }));

  return (
    <>
      {/* Beside the form, not in it: the dialog has its own form. */}
      <UnsavedChangesGuard dirty={dirty && !pending} />
      <form ref={formRef} action={action} noValidate className="flex flex-col gap-8">
        {source === "job" ? (
          <JobText value={values.rawText} onValue={(rawText) => set("rawText", rawText)} error={errors.rawText} />
        ) : (
          <RoleCombobox
            id="targetRole"
            name="targetRole"
            label="What are you preparing for?"
            hint="A role in your own words, like “Backend engineer at a fintech” or “Data analyst internship”."
            value={values.targetRole}
            onValue={(targetRole) => set("targetRole", targetRole)}
            error={errors.targetRole}
          />
        )}

        <fieldset aria-describedby="hours-message" className="flex flex-col gap-2.5">
          <legend className="field-label mb-2.5">How much time can you give each week?</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {HOURS_PER_WEEK.map((option) => (
              <label
                key={option.value}
                className="group relative flex cursor-pointer flex-col gap-0.5 rounded-tile bg-ground px-4 py-3 shadow-clay-press transition-[box-shadow,background-color] hover:not-has-[:checked]:bg-raised/70 hover:not-has-[:checked]:shadow-[var(--clay-1)] has-[:checked]:bg-raised has-[:checked]:shadow-clay-1 has-[:checked]:outline-2 has-[:checked]:-outline-offset-2 has-[:checked]:outline-pine has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-pine forced-colors:border forced-colors:border-[CanvasText]"
              >
                <input
                  type="radio"
                  name="hoursPerWeek"
                  value={option.value}
                  checked={values.hoursPerWeek === option.value}
                  onChange={() => set("hoursPerWeek", option.value)}
                  className="sr-only"
                />
                <span className="flex items-center justify-between gap-2 text-[16px] font-bold text-ink tabular-nums">
                  {option.label}
                  <span className="hidden size-6 place-items-center rounded-full bg-pine text-paper group-has-[:checked]:grid">
                    <Icon icon={Tick02Icon} size={14} aria-hidden="true" />
                  </span>
                </span>
                <span className="text-[14px] leading-snug text-ink-2">{option.detail}</span>
              </label>
            ))}
          </div>
          {errors.hoursPerWeek ? (
            <p id="hours-message" className="flex items-start gap-1.5 text-sm font-medium text-copper-ink">
              <Icon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              {errors.hoursPerWeek}
            </p>
          ) : (
            <p id="hours-message" className="text-sm text-ink-3">
              Be honest rather than hopeful. The roadmap is sized to fit, and you can change this later.
            </p>
          )}
        </fieldset>

        <TextField
          id="targetDate"
          name="targetDate"
          type="date"
          label="When is your interview or deadline?"
          labelAside={<span className="text-sm text-ink-3">Optional</span>}
          hint="Leave it empty if there’s no date yet."
          min={dateRange.min}
          max={dateRange.max}
          value={values.targetDate}
          onChange={(event) => set("targetDate", event.target.value)}
          error={errors.targetDate}
          className="tabular-nums sm:max-w-[260px]"
        />

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="notes" className="field-label">
              Anything else we should know?
            </label>
            <span className="text-sm text-ink-3">Optional</span>
          </div>
          <textarea
            id="notes"
            name="notes"
            rows={3}
            maxLength={1000}
            value={values.notes}
            onChange={(event) => set("notes", event.target.value)}
            placeholder="Aiming for product companies. System design feels weak. I can only study on weekends."
            className="field-input field-sizing-content min-h-28 py-3 text-[16px] leading-relaxed"
            aria-invalid={errors.notes ? true : undefined}
            aria-describedby="notes-message"
          />
          {errors.notes ? (
            <p id="notes-message" className="flex items-start gap-1.5 text-sm font-medium text-copper-ink">
              <Icon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              {errors.notes}
            </p>
          ) : (
            <p id="notes-message" className="text-sm text-ink-3">
              Companies you’re aiming for, what feels weak, when you can study. It all shapes the plan.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3">
          {state?.message ? <FormNotice tone="error">{state.message}</FormNotice> : null}
          <SubmitButton pending={pending} pendingLabel="Saving…">
            Save and continue
          </SubmitButton>
          <p className="text-center text-sm text-ink-3">
            {source === "job"
              ? "Next, we read the job description and ask a few quick questions. Saving doesn’t use a credit."
              : "Next, a few quick questions. Saving your goal doesn’t use a credit."}
          </p>
        </div>
      </form>
    </>
  );
}

const JOB_PLACEHOLDER = [
  "Backend Engineer, Payments",
  "",
  "What you’ll do",
  "• Build and run the APIs behind our checkout…",
  "",
  "What we’re looking for",
  "• 2+ years with Node.js or Go",
  "• Strong SQL…",
].join("\n");

/**
 * The pasted post. It grows with its text up to a cap, then scrolls. The
 * count only turns to a warning near the limit, so it doesn't nag while typing.
 */
function JobText({ value, onValue, error }: { value: string; onValue: (value: string) => void; error?: string }) {
  const length = value.trim().length;
  const short = length > 0 && length < JOB_TEXT.min;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="rawText" className="field-label">
        Paste the job description
      </label>
      <p id="rawText-hint" className="text-sm text-ink-3">
        The whole post: the role, what it involves and what it asks for. We read it once, and plan your roadmap and
        practice interview around it.
      </p>
      <textarea
        id="rawText"
        name="rawText"
        maxLength={JOB_TEXT.max}
        value={value}
        onChange={(event) => onValue(event.target.value)}
        placeholder={JOB_PLACEHOLDER}
        className="field-input field-sizing-content mt-1 min-h-[12lh] max-h-[28lh] w-full py-3 text-[15px] leading-relaxed"
        aria-invalid={error ? true : undefined}
        aria-describedby="rawText-hint rawText-message"
      />
      {error ? (
        <p id="rawText-message" className="flex items-start gap-1.5 text-sm font-medium text-copper-ink">
          <Icon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : (
        <p id="rawText-message" className="text-sm text-ink-3 tabular-nums">
          {short
            ? `A bit more, please: job descriptions are usually at least ${JOB_TEXT.min} characters.`
            : length > 0
              ? `${length.toLocaleString("en-GB")} characters`
              : "Copy it from the job site or the recruiter’s email. Links can’t be read yet."}
        </p>
      )}
    </div>
  );
}
