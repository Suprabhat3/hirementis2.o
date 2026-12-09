"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { AlertCircleIcon, CheckmarkCircle02Icon, Loading03Icon, ViewIcon, ViewOffSlashIcon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  id: string;
  label: string;
  /** Shown under the field when there is no error. */
  hint?: ReactNode;
  error?: string | null;
  /** Extra content on the label row, e.g. a "Forgot password?" link. */
  labelAside?: ReactNode;
};

function FieldMessage({ id, hint, error }: { id: string; hint?: ReactNode; error?: string | null }) {
  if (error) {
    return (
      <p id={`${id}-message`} className="flex items-start gap-1.5 text-sm font-medium text-copper-ink">
        <Icon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        {error}
      </p>
    );
  }
  if (hint) {
    return (
      <p id={`${id}-message`} className="text-sm text-ink-3">
        {hint}
      </p>
    );
  }
  return null;
}

/** A labelled pressed-well text field (DESIGN.md › Inputs). */
export function TextField({ id, label, hint, error, labelAside, className, ...input }: FieldProps) {
  const describedBy = error || hint ? `${id}-message` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        {labelAside}
      </div>
      <input
        id={id}
        className={`field-input ${className ?? ""}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...input}
      />
      <FieldMessage id={id} hint={hint} error={error} />
    </div>
  );
}

/** Password field with a show/hide key inside the well. */
export function PasswordField({ id, label, hint, error, labelAside, ...input }: Omit<FieldProps, "type">) {
  const [visible, setVisible] = useState(false);
  const describedBy = error || hint ? `${id}-message` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        {labelAside}
      </div>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          className="field-input pr-14"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...input}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={id}
          className="absolute top-1/2 right-1.5 grid size-11 -translate-y-1/2 place-items-center rounded-chip text-ink-2 hover:text-ink"
        >
          {visible ? <Icon icon={ViewOffSlashIcon} aria-hidden="true" /> : <Icon icon={ViewIcon} aria-hidden="true" />}
        </button>
      </div>
      <FieldMessage id={id} hint={hint} error={error} />
    </div>
  );
}

/** Form-level message. Errors are copper (gap colour), confirmations mint. */
export function FormNotice({
  tone,
  children,
  id,
  announce = true,
}: {
  tone: "error" | "success";
  children: ReactNode;
  id?: string;
  /**
   * Set false when a persistent live region elsewhere already announces this
   * change: a status region inserted already filled is often not read out.
   */
  announce?: boolean;
}) {
  const isError = tone === "error";
  const glyph = isError ? AlertCircleIcon : CheckmarkCircle02Icon;
  return (
    <div
      id={id}
      role={announce ? (isError ? "alert" : "status") : undefined}
      className={`flex items-start gap-2.5 rounded-well px-4 py-3 text-ui leading-snug font-medium ${
        isError ? "border-2 border-copper bg-copper-wash text-copper-ink" : "bg-mint-wash text-pine-ink"
      }`}
    >
      <Icon icon={glyph} className="mt-px shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

/**
 * The page's one pine action. Shows a pressed, busy state while pending.
 * It is never `disabled` while pending, so focus stays on it; clicks (and
 * Enter in a field, which clicks the default button) are cancelled instead.
 */
export function SubmitButton({
  pending,
  pendingLabel,
  children,
}: {
  pending: boolean;
  pendingLabel: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      className="btn btn-pine w-full"
      aria-disabled={pending || undefined}
      aria-busy={pending || undefined}
      onClick={(event) => {
        if (pending) event.preventDefault();
      }}
    >
      {pending ? (
        <>
          <Icon icon={Loading03Icon} className="motion-safe:animate-spin" aria-hidden="true" />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}
