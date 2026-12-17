"use client";

import { AlertCircleIcon, type Add01Icon } from "@hugeicons/core-free-icons";
import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

import { Icon } from "@/components/ui/icon";
import { MONTHS } from "@/modules/onboarding/month-year";
import { placeholdersIn } from "@/modules/resumes/content";

/*
 * Form pieces for the resume editor. The form sits on paper (long text), so
 * fields are pressed wells and actions are flat text buttons, as on the
 * onboarding review sheet, a little denser because the editor holds a lot.
 */

/** Shown once text reaches this share of its limit, so the hint isn't noise while typing. */
const LIMIT_HINT_AT = 0.85;

/** "112 of 120" near the limit, and the blanks still to fill in. */
function FieldNotes({ id, value, max, hint }: { id: string; value: string; max?: number; hint?: string }) {
  const blanks = placeholdersIn(value);
  const near = max !== undefined && value.length >= max * LIMIT_HINT_AT;
  if (!blanks.length && !near && !hint) return null;
  return (
    <div id={`${id}-notes`} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-sm">
      {blanks.length ? (
        <p className="flex min-w-0 items-start gap-1.5 font-medium text-copper-ink">
          <Icon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="wrap-anywhere">
            {blanks.length === 1 ? "Fill in the blank: " : `Fill in ${blanks.length} blanks: `}
            {blanks.join(", ")}
          </span>
        </p>
      ) : hint ? (
        <p className="text-ink-3">{hint}</p>
      ) : (
        <span />
      )}
      {near ? (
        <p className={`shrink-0 tabular-nums ${value.length > max! ? "font-semibold text-copper-ink" : "text-ink-3"}`}>
          {value.length} of {max}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, value: string, max?: number, hint?: string) {
  const has = placeholdersIn(value).length > 0 || (max !== undefined && value.length >= max * LIMIT_HINT_AT) || Boolean(hint);
  return has ? `${id}-notes` : undefined;
}

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "onChange" | "value" | "maxLength"> & {
  id: string;
  label: string;
  value: string;
  onValue: (value: string) => void;
  max?: number;
  hint?: string;
  optional?: boolean;
};

export function TextField({ id, label, value, onValue, max, hint, optional, className = "", ...rest }: TextFieldProps) {
  const blanks = placeholdersIn(value).length > 0;
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="field-label flex items-baseline justify-between gap-3">
        {label}
        {optional ? <span className="text-sm font-normal text-ink-3">Optional</span> : null}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onValue(event.target.value)}
        maxLength={max}
        aria-describedby={describedBy(id, value, max, hint)}
        data-blank={blanks || undefined}
        className="field-input hm-resume-field min-h-11 px-3.5 text-ui"
        {...rest}
      />
      <FieldNotes id={id} value={value} max={max} hint={hint} />
    </div>
  );
}

type TextAreaFieldProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id" | "onChange" | "value" | "maxLength"> & {
  id: string;
  label: string;
  value: string;
  onValue: (value: string) => void;
  max?: number;
  hint?: string;
  /** Hide the label visually (bullets: the entry heading names them). */
  hideLabel?: boolean;
  /** One line that grows as you type, instead of a 3-line box. */
  singleLine?: boolean;
};

/** A text area that grows with its text (field-sizing: content; older browsers scroll instead). */
export function TextAreaField({ id, label, value, onValue, max, hint, hideLabel, singleLine, className = "", ...rest }: TextAreaFieldProps) {
  const blanks = placeholdersIn(value).length > 0;
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "field-label"}>
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        onChange={(event) => onValue(event.target.value)}
        maxLength={max}
        rows={singleLine ? 1 : 3}
        aria-describedby={describedBy(id, value, max, hint)}
        data-blank={blanks || undefined}
        className={`field-input hm-resume-field field-sizing-content resize-none px-3.5 py-2.5 text-ui leading-normal ${
          singleLine ? "min-h-11" : "min-h-24"
        }`}
        {...rest}
      />
      <FieldNotes id={id} value={value} max={max} hint={hint} />
    </div>
  );
}

const THIS_YEAR = new Date().getFullYear();
/** Years offered in date selects: a few ahead for expected graduation, back far enough for any career. */
const YEARS = Array.from({ length: 66 }, (_, index) => String(THIS_YEAR + 5 - index));

/**
 * A resume date as a month select and a year select, stored as "YYYY-MM" or
 * "YYYY" (null when no year). The month is optional, the year isn't.
 */
export function DateField({
  id,
  label,
  value,
  onValue,
  disabled,
}: {
  id: string;
  label: string;
  value: string | null;
  onValue: (value: string | null) => void;
  disabled?: boolean;
}) {
  const [year = "", month = ""] = value ? value.split("-") : [];
  const set = (nextYear: string, nextMonth: string) => onValue(nextYear ? (nextMonth ? `${nextYear}-${nextMonth}` : nextYear) : null);
  return (
    <fieldset className="flex min-w-0 flex-col gap-1" disabled={disabled}>
      <legend className="field-label mb-1">{label}</legend>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <select
          id={`${id}-month`}
          aria-label={`${label}: month`}
          value={month}
          onChange={(event) => set(year || String(THIS_YEAR), event.target.value)}
          className="field-input hm-resume-field min-h-11 px-3 text-ui disabled:text-ink-3"
        >
          <option value="">Month</option>
          {MONTHS.map((name, index) => (
            <option key={name} value={String(index + 1).padStart(2, "0")}>
              {name}
            </option>
          ))}
        </select>
        <select
          id={`${id}-year`}
          aria-label={`${label}: year`}
          value={year}
          onChange={(event) => set(event.target.value, event.target.value ? month : "")}
          className="field-input hm-resume-field min-h-11 px-3 text-ui tabular-nums disabled:text-ink-3"
        >
          <option value="">Year</option>
          {year && !YEARS.includes(year) ? <option value={year}>{year}</option> : null}
          {YEARS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}

/**
 * A flat text action on paper (add, move, hide, remove), with an optional
 * leading icon. Always shows its words; the hit area is 44px tall.
 */
export function FlatButton({
  icon,
  children,
  onClick,
  tone = "quiet",
  size = "md",
  disabled,
  label,
  expanded,
  controls,
  pressed,
  className = "",
  id,
}: {
  icon?: typeof Add01Icon;
  children: ReactNode;
  onClick: () => void;
  tone?: "pine" | "quiet" | "danger";
  size?: "sm" | "md";
  disabled?: boolean;
  /** A fuller accessible name when the visible words need context ("Move Razorpay up"). */
  label?: string;
  expanded?: boolean;
  controls?: string;
  pressed?: boolean;
  className?: string;
  id?: string;
}) {
  const toneClass =
    tone === "pine"
      ? "text-pine-ink hover:bg-mint-wash"
      : tone === "danger"
        ? "text-ink-2 hover:bg-copper-wash hover:text-copper-ink"
        : "text-ink-2 hover:bg-paper-tint hover:text-ink";
  return (
    <button
      type="button"
      id={id}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-pressed={pressed}
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-chip font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:text-ink-3 disabled:opacity-60 disabled:hover:bg-transparent ${
        size === "sm" ? "px-2 text-label" : "px-3 text-ui"
      } ${toneClass} ${className}`}
    >
      {icon ? <Icon icon={icon} size={size === "sm" ? 16 : 18} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
