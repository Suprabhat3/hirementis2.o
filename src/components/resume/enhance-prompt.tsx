"use client";

import { MagicWand01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useId, useRef, useState } from "react";

import { Icon } from "@/components/ui/icon";
import { RESUME_LIMITS } from "@/modules/resumes/config";
import type { UsageCount } from "@/modules/resumes/types";

import { FLAT_BUTTON, QUIET_BUTTON, Spinner, TEXTAREA, UsageLine } from "./panel-parts";

const LIMIT_MESSAGE = "You’ve used today’s AI edits. Your resume is saved. Try again tomorrow.";

/**
 * "Enhance with AI" (docs/RESUME_BUILDER_PLAN.md § 4.2): a flat action that
 * opens a prompt box for rough facts, on the whole resume, a section or an
 * entry. What comes back goes to the review panel, never straight in.
 *
 * `initialPrompt` (from the ATS check's "Fix with AI") opens the box filled in.
 */
export function EnhancePrompt({
  label,
  placeholder,
  usage,
  busy,
  defaultOpen = false,
  initialPrompt,
  onSubmit,
}: {
  label: string;
  placeholder: string;
  usage: UsageCount;
  busy: boolean;
  defaultOpen?: boolean;
  initialPrompt?: string;
  onSubmit: (prompt: string) => void;
}) {
  const [open, setOpen] = useState(defaultOpen || Boolean(initialPrompt));
  const [prompt, setPrompt] = useState(initialPrompt ?? "");
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();
  const hintId = useId();
  const usageId = useId();
  const errorId = useId();
  const spent = usage.used >= usage.limit;

  // A new "Fix with AI" prompt replaces what was there and takes focus.
  const [seenInitial, setSeenInitial] = useState(initialPrompt);
  if (initialPrompt !== seenInitial) {
    setSeenInitial(initialPrompt);
    if (initialPrompt) {
      setPrompt(initialPrompt);
      setOpen(true);
    }
  }
  useEffect(() => {
    if (initialPrompt) textareaRef.current?.focus();
  }, [initialPrompt]);

  function submit() {
    if (busy || spent) return;
    const text = prompt.trim();
    if (!text) {
      setError("Write a few words about what to change, or the facts to add.");
      textareaRef.current?.focus();
      return;
    }
    setError(null);
    onSubmit(text);
  }

  if (!open) {
    return (
      <button
        type="button"
        className={`${FLAT_BUTTON} -mx-3`}
        aria-expanded="false"
        onClick={() => {
          setOpen(true);
          // Focus once the box exists.
          requestAnimationFrame(() => textareaRef.current?.focus());
        }}
      >
        <Icon icon={MagicWand01Icon} size={18} aria-hidden="true" />
        {label}
      </button>
    );
  }

  const remaining = RESUME_LIMITS.promptChars - prompt.length;
  return (
    <form
      className="flex flex-col gap-2 rounded-well bg-paper-tint p-3 ring-1 ring-line sm:p-4"
      aria-busy={busy || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor={fieldId} className="field-label flex items-center gap-2 text-ink">
        <Icon icon={MagicWand01Icon} size={18} className="text-pine-ink" aria-hidden="true" />
        {label}
      </label>
      <p id={hintId} className="text-meta leading-snug text-ink-2">
        Write rough facts in your own words. The AI writes the resume text, and you review each change before it goes in.
      </p>
      <textarea
        ref={textareaRef}
        id={fieldId}
        value={prompt}
        maxLength={RESUME_LIMITS.promptChars}
        placeholder={placeholder}
        rows={3}
        aria-describedby={`${hintId} ${usageId}${error ? ` ${errorId}` : ""}`}
        aria-invalid={error ? true : undefined}
        className={TEXTAREA}
        onChange={(event) => {
          setPrompt(event.target.value);
          if (error) setError(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            submit();
          }
        }}
      />
      {error ? (
        <p id={errorId} className="text-meta font-medium text-copper-ink">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <UsageLine id={usageId} usage={usage} noun="AI edits" limitMessage={LIMIT_MESSAGE} />
        {remaining < 200 ? (
          <p className="text-meta text-ink-3 tabular-nums" aria-live="polite">
            {remaining} characters left
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          className="btn btn-clay"
          disabled={spent}
          aria-busy={busy || undefined}
          aria-disabled={busy || undefined}
          onClick={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          {busy ? (
            <>
              <Spinner />
              Writing…
            </>
          ) : (
            "Write with AI"
          )}
        </button>
        <button type="button" className={QUIET_BUTTON} disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </button>
        <span className="ml-auto hidden text-label text-ink-3 sm:inline">Ctrl + Enter to send</span>
      </div>
    </form>
  );
}
