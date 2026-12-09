"use client";

import { useId, useRef, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Add01Icon, AlertCircleIcon, Cancel01Icon, Delete02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";
import { MONTHS, type MonthYear } from "@/modules/onboarding/month-year";

/*
 * Pieces of the review sheet. It is paper (long text), so nothing on it is
 * raised clay: actions are flat pine-ink text buttons and fields are pressed
 * wells, which DESIGN.md allows on paper.
 */

function ErrorText({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm font-medium text-copper-ink">
      <Icon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      {error}
    </p>
  );
}

function Label({ htmlFor, children, optional }: { htmlFor?: string; children: ReactNode; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="field-label flex items-baseline justify-between gap-3">
      {children}
      {optional ? <span className="text-sm font-normal text-ink-3">Optional</span> : null}
    </label>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "onChange" | "value"> & {
  id: string;
  label: string;
  value: string;
  onValue: (value: string) => void;
  error?: string;
  hint?: string;
  optional?: boolean;
};

export function Input({ id, label, value, onValue, error, hint, optional, className = "", ...rest }: InputProps) {
  const messageId = `${id}-message`;
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <Label htmlFor={id} optional={optional}>
        {label}
      </Label>
      <input
        id={id}
        value={value}
        onChange={(event) => onValue(event.target.value)}
        className="field-input min-h-12 text-body"
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        {...rest}
      />
      {error ? <ErrorText id={messageId} error={error} /> : hint ? <p id={messageId} className="text-sm text-ink-3">{hint}</p> : null}
    </div>
  );
}

type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id" | "onChange" | "value"> & {
  id: string;
  label: string;
  value: string;
  onValue: (value: string) => void;
  error?: string;
  hint?: string;
  optional?: boolean;
};

export function TextArea({ id, label, value, onValue, error, hint, optional, className = "", ...rest }: TextAreaProps) {
  const messageId = `${id}-message`;
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <Label htmlFor={id} optional={optional}>
        {label}
      </Label>
      <textarea
        id={id}
        value={value}
        onChange={(event) => onValue(event.target.value)}
        rows={3}
        className="field-input field-sizing-content min-h-24 py-3 text-body leading-relaxed"
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        {...rest}
      />
      {error ? <ErrorText id={messageId} error={error} /> : hint ? <p id={messageId} className="text-sm text-ink-3">{hint}</p> : null}
    </div>
  );
}

/** Month (optional) and year. Two plain controls work in every browser, unlike type="month". */
export function MonthYearField({
  id,
  label,
  value,
  onValue,
  error,
  disabled,
}: {
  id: string;
  label: string;
  value: MonthYear;
  onValue: (value: MonthYear) => void;
  error?: string;
  disabled?: boolean;
}) {
  const messageId = `${id}-message`;
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5" disabled={disabled} aria-describedby={error ? messageId : undefined}>
      <legend className="field-label mb-1.5">{label}</legend>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <select
          id={`${id}-month`}
          aria-label={`${label}: month`}
          value={value.month}
          onChange={(event) => onValue({ ...value, month: event.target.value })}
          aria-invalid={error ? true : undefined}
          className="field-input min-h-12 pr-3 text-body disabled:text-ink-3"
        >
          <option value="">Month</option>
          {MONTHS.map((name, index) => (
            <option key={name} value={String(index + 1).padStart(2, "0")}>
              {name}
            </option>
          ))}
        </select>
        <input
          id={`${id}-year`}
          aria-label={`${label}: year`}
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          placeholder="Year"
          value={value.year}
          onChange={(event) => onValue({ ...value, year: event.target.value.replace(/\D/g, "") })}
          aria-invalid={error ? true : undefined}
          className="field-input min-h-12 text-body tabular-nums disabled:text-ink-3"
        />
      </div>
      <ErrorText id={messageId} error={error} />
    </fieldset>
  );
}

/** A flat text action on paper (add, edit, remove). 44px tall for touch. */
export function PaperAction({
  icon,
  children,
  onClick,
  label,
  tone = "pine",
  action,
  expanded,
  controls,
}: {
  icon: typeof Add01Icon;
  children?: ReactNode;
  onClick: () => void;
  /** Accessible name when the button shows only an icon. */
  label?: string;
  tone?: "pine" | "quiet";
  /** Marks the button (`data-action`) so focus can find it after a removal. */
  action?: "add" | "remove";
  /** For a disclosure toggle: aria-expanded and the panel it opens. */
  expanded?: boolean;
  controls?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={controls}
      data-action={action}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-chip px-3 text-ui font-semibold transition-colors ${
        tone === "pine" ? "text-pine-ink hover:bg-mint-wash" : "text-ink-2 hover:bg-paper-tint hover:text-ink"
      }`}
    >
      <Icon icon={icon} size={18} aria-hidden="true" />
      {children}
    </button>
  );
}

export function SectionHeading({
  id,
  title,
  count,
  onAdd,
  addLabel,
}: {
  id: string;
  title: string;
  count?: number;
  onAdd?: () => void;
  addLabel?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id={id} className="text-title leading-[1.2] font-bold tracking-[-0.015em] text-ink">
        {title}
        {count ? <span className="ml-2 font-sans text-ui font-semibold text-ink-3 tabular-nums">{count}</span> : null}
      </h2>
      {onAdd ? (
        <PaperAction icon={Add01Icon} onClick={onAdd} action="add">
          {addLabel}
        </PaperAction>
      ) : null}
    </div>
  );
}

/**
 * One experience, school, project or certificate: a summary line, with its
 * fields open below while editing. New and invalid entries start open.
 */
export function EntryRow({
  summary,
  meta,
  name,
  open,
  onToggle,
  onRemove,
  hasError,
  children,
}: {
  summary: string;
  meta: string;
  name: string;
  open: boolean;
  onToggle: () => void;
  onRemove: () => void;
  hasError: boolean;
  children: ReactNode;
}) {
  const panelId = `${useId()}-fields`;
  const rowRef = useRef<HTMLLIElement>(null);

  // Removing the row takes its focused Remove button with it. Send focus to
  // the next row's Remove, else the previous one's, else the section's Add.
  function remove() {
    const row = rowRef.current;
    const removeIn = (el: Element | null | undefined) => el?.querySelector<HTMLElement>('[data-action="remove"]');
    const target =
      removeIn(row?.nextElementSibling) ??
      removeIn(row?.previousElementSibling) ??
      row?.closest("section")?.querySelector<HTMLElement>('[data-action="add"]');
    onRemove();
    requestAnimationFrame(() => target?.focus());
  }

  return (
    <li ref={rowRef} className="border-t border-line py-5 first:border-t-0 first:pt-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 pt-2">
          <p className={`font-semibold ${summary ? "text-ink" : "text-ink-3"} break-words`}>{summary || `New ${name}`}</p>
          {meta ? <p className="text-meta text-ink-2">{meta}</p> : null}
          {hasError && !open ? (
            <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-copper-ink">
              <Icon icon={AlertCircleIcon} size={16} aria-hidden="true" />
              Needs a fix
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center">
          <PaperAction
            icon={open ? Cancel01Icon : PencilEdit02Icon}
            onClick={onToggle}
            tone="quiet"
            label={open ? `Close ${name}` : `Edit ${summary || name}`}
            expanded={open}
            controls={panelId}
          >
            <span className="hidden sm:inline">{open ? "Close" : "Edit"}</span>
          </PaperAction>
          <PaperAction icon={Delete02Icon} onClick={remove} tone="quiet" label={`Remove ${summary || name}`} action="remove" />
        </div>
      </div>
      {/* Always mounted, so the toggle's aria-controls always points at it. */}
      <div id={panelId} hidden={!open} className="mt-4 grid gap-4 sm:grid-cols-2">
        {open ? children : null}
      </div>
    </li>
  );
}

/** Skills as removable tags, with a field to add more (Enter or the Add button). */
export function SkillsEditor({ skills, onChange, error }: { skills: string[]; onChange: (skills: string[]) => void; error?: string }) {
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLUListElement>(null);

  // The focused × goes with its chip: move to the next chip's ×, else the
  // previous one's, else the "Add a skill" field.
  function remove(skill: string, index: number) {
    const buttons = listRef.current?.querySelectorAll<HTMLElement>("button");
    const target = buttons?.[index + 1] ?? buttons?.[index - 1] ?? document.getElementById("skill-new");
    onChange(skills.filter((item) => item !== skill));
    requestAnimationFrame(() => target?.focus());
  }

  function add() {
    const names = draft.split(",").map((name) => name.trim()).filter(Boolean);
    if (!names.length) return;
    const known = new Set(skills.map((skill) => skill.toLowerCase()));
    onChange([...skills, ...names.filter((name) => !known.has(name.toLowerCase()))]);
    setDraft("");
  }

  return (
    <div className="flex flex-col gap-4">
      {skills.length ? (
        <ul ref={listRef} className="flex flex-wrap gap-2" aria-label="Your skills">
          {skills.map((skill, index) => (
            <li key={skill} className="flex min-h-10 items-center gap-1 rounded-chip border border-line bg-paper-tint py-1 pr-1 pl-3 text-ui font-medium text-ink">
              {skill}
              <button
                type="button"
                onClick={() => remove(skill, index)}
                aria-label={`Remove ${skill}`}
                className="grid size-8 place-items-center rounded-[10px] text-ink-3 hover:bg-line/50 hover:text-ink"
              >
                <Icon icon={Cancel01Icon} size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ui text-ink-2">No skills yet. Add the tools, languages and strengths you use.</p>
      )}
      <div className="flex items-end gap-2">
        <Input
          id="skill-new"
          label="Add a skill"
          value={draft}
          onValue={setDraft}
          placeholder="SQL, React, Public speaking"
          hint="Separate several with commas."
          error={error}
          className="flex-1"
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
        <div className="mb-7">
          <PaperAction icon={Add01Icon} onClick={add}>
            Add
          </PaperAction>
        </div>
      </div>
    </div>
  );
}
