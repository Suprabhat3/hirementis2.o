"use client";

import { useActionState, useEffect, useRef, useState, type ChangeEvent } from "react";
import { AlertCircleIcon, Tick02Icon } from "@hugeicons/core-free-icons";

import { SubmitButton, TextField } from "@/components/auth/fields";
import { RoleCombobox } from "@/components/onboarding/role-combobox";
import { Icon } from "@/components/ui/icon";
import { UnsavedChangesGuard } from "@/components/ui/unsaved-changes";
import { saveAbout } from "@/modules/onboarding/actions";
import type { CURRENT_STATUSES } from "@/modules/onboarding/schemas";

type Status = (typeof CURRENT_STATUSES)[number];

const STATUS_OPTIONS: { value: Status; label: string; detail: string }[] = [
  { value: "student", label: "Student", detail: "Studying, or just graduated" },
  { value: "working", label: "Working", detail: "In a job and aiming higher" },
  { value: "switching", label: "Switching careers", detail: "Moving into a new field" },
];

type Defaults = { name: string; location: string; currentStatus: Status | null; targetRole: string };

/** `editing`: onboarding is already done, so saving returns to the dashboard. */
export function AboutForm({ defaults, editing = false }: { defaults: Defaults; editing?: boolean }) {
  // Controlled fields: a server action resets uncontrolled inputs, which would
  // wipe what they typed whenever validation fails.
  const [values, setValues] = useState(defaults);
  const [state, action, pending] = useActionState(saveAbout, null);
  const errors = state?.errors ?? {};
  const formRef = useRef<HTMLFormElement>(null);
  // Anything typed or picked that differs from what was loaded asks before leaving.
  const dirty = (Object.keys(defaults) as (keyof Defaults)[]).some((key) => (values[key] ?? "") !== (defaults[key] ?? ""));
  // Which save button was pressed, so only that one shows "Saving…".
  const [then, setThen] = useState<"next" | "dashboard">("next");

  // After a failed save, move focus to the first field that needs fixing.
  useEffect(() => {
    const found = state?.errors ?? {};
    const first = (["name", "currentStatus", "location", "targetRole"] as const).find((key) => found[key]);
    const field = first ? formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`) : null;
    if (!field) return;
    // The radios are visually hidden, and focus moved by script may not match
    // :focus-visible, so ask their choice card to show the ring until blur.
    if (first === "currentStatus") field.closest("fieldset")?.setAttribute("data-focus-ring", "");
    // The role box opens its list on focus; not when focus is moved for an error.
    if (field.getAttribute("role") === "combobox") field.dataset.quietFocus = "";
    field.focus();
  }, [state]);

  const set = (key: keyof Defaults) => (event: ChangeEvent<HTMLInputElement>) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  return (
    <>
      {/* Beside the form, not in it: the dialog has its own form. */}
      <UnsavedChangesGuard dirty={dirty} />
    <form
      ref={formRef}
      action={action}
      // Enter in a field, or the pine button, means "continue"; only the clay button says otherwise.
      onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        setThen(submitter?.getAttribute("value") === "dashboard" ? "dashboard" : "next");
      }}
      noValidate
      className="flex flex-col gap-7"
    >
      <TextField
        id="name"
        name="name"
        label="Your name"
        autoComplete="name"
        aria-required="true"
        value={values.name}
        onChange={set("name")}
        error={errors.name}
      />

      <fieldset
        role="radiogroup"
        aria-required="true"
        aria-describedby={errors.currentStatus ? "status-message" : undefined}
        onBlur={(event) => event.currentTarget.removeAttribute("data-focus-ring")}
        className="group/status flex flex-col gap-2.5"
      >
        <legend className="field-label mb-2.5">Which fits you best?</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {STATUS_OPTIONS.map((option) => (
            <label
              key={option.value}
              className="group relative flex cursor-pointer flex-col gap-1 rounded-tile bg-ground px-4 py-3.5 shadow-clay-press transition-[box-shadow,background-color] hover:not-has-[:checked]:bg-raised/70 hover:not-has-[:checked]:shadow-[var(--clay-1)] has-[:checked]:bg-raised has-[:checked]:shadow-clay-1 has-[:checked]:outline-2 has-[:checked]:-outline-offset-2 has-[:checked]:outline-pine has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-pine group-data-[focus-ring]/status:has-[:focus]:outline-3 group-data-[focus-ring]/status:has-[:focus]:outline-offset-3 group-data-[focus-ring]/status:has-[:focus]:outline-pine forced-colors:border forced-colors:border-[CanvasText]"
            >
              <input
                type="radio"
                name="currentStatus"
                value={option.value}
                checked={values.currentStatus === option.value}
                onChange={() => setValues((current) => ({ ...current, currentStatus: option.value }))}
                className="sr-only"
              />
              <span className="flex items-center justify-between gap-2 text-body font-bold text-ink">
                {option.label}
                <span className="hidden size-6 place-items-center rounded-full bg-pine text-paper group-has-[:checked]:grid">
                  <Icon icon={Tick02Icon} size={14} aria-hidden="true" />
                </span>
              </span>
              <span className="text-meta leading-snug text-ink-2">{option.detail}</span>
            </label>
          ))}
        </div>
        {errors.currentStatus ? (
          <p id="status-message" className="flex items-start gap-1.5 text-sm font-medium text-copper-ink">
            <Icon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            {errors.currentStatus}
          </p>
        ) : null}
      </fieldset>

      <TextField
        id="location"
        name="location"
        label="Where are you based?"
        labelAside={<span className="text-sm text-ink-3">Optional</span>}
        autoComplete="address-level2"
        placeholder="Pune, India"
        value={values.location}
        onChange={set("location")}
        error={errors.location}
      />

      <RoleCombobox
        id="targetRole"
        name="targetRole"
        label="The role you’re aiming for"
        labelAside={<span className="text-sm text-ink-3">Optional</span>}
        hint="Pick a popular role or type your own. You can change it later."
        value={values.targetRole}
        onValue={(targetRole) => setValues((current) => ({ ...current, targetRole }))}
        error={errors.targetRole}
      />

      {editing ? (
        // Editing a finished profile: carry on through the steps, or save and leave.
        <div className="flex flex-col gap-3 sm:flex-row-reverse sm:items-center">
          <div className="sm:flex-1">
            <SubmitButton pending={pending && then === "next"} pendingLabel="Saving…">
              Save and continue
            </SubmitButton>
          </div>
          <button
            type="submit"
            name="then"
            value="dashboard"
            aria-disabled={pending || undefined}
            onClick={(event) => {
              if (pending) event.preventDefault();
            }}
            aria-busy={(pending && then === "dashboard") || undefined}
            className="btn btn-clay"
          >
            {pending && then === "dashboard" ? "Saving…" : "Save and go to dashboard"}
          </button>
        </div>
      ) : (
        <SubmitButton pending={pending} pendingLabel="Saving…">
          Continue
        </SubmitButton>
      )}
    </form>
    </>
  );
}
