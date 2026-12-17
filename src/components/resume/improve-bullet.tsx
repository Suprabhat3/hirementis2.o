"use client";

import { MagicWand01Icon } from "@hugeicons/core-free-icons";
import { useId, useRef, useState, useTransition } from "react";

import { Icon } from "@/components/ui/icon";
import { improveBullet } from "@/modules/resumes/ai-actions";
import type { ResumeContent } from "@/modules/resumes/content";
import type { UsageCount } from "@/modules/resumes/types";

import { CheckThis, ErrorNotice, FLAT_BUTTON, MarkedText, QUIET_BUTTON, Spinner, usageText } from "./panel-parts";

type Option = { text: string; checkNumbers: string[]; placeholders: string[] };

const LIMIT_MESSAGE = "You’ve used today’s AI edits. Try again tomorrow.";

/**
 * One-click "Improve" on a bullet (docs/RESUME_BUILDER_PLAN.md § 4.2, § 5):
 * asks the AI for three rewrites and shows them in a disclosure under the
 * bullet. An inline disclosure rather than a floating popover, because the
 * options are sentences that need room, and it stays in reading order for
 * screen readers. Escape closes it and returns focus to "Improve".
 */
export function ImproveBullet({
  resumeId,
  sectionId,
  itemId,
  bulletId,
  getContent,
  usage,
  onUsage,
  onPick,
}: {
  resumeId: string;
  sectionId: string;
  itemId: string;
  bulletId: string;
  getContent: () => ResumeContent;
  usage: UsageCount;
  onUsage: (usage: UsageCount) => void;
  onPick: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Option[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const regionId = useId();
  const headingId = useId();
  const spent = usage.used >= usage.limit;

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function run() {
    setOpen(true);
    setError(null);
    setOptions(null);
    startTransition(async () => {
      try {
        const result = await improveBullet({ resumeId, sectionId, itemId, bulletId }, getContent());
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onUsage(result.usage);
        setOptions(result.options);
        // Move focus to the results so keyboard users land on the choices.
        requestAnimationFrame(() => regionRef.current?.querySelector<HTMLElement>("h3")?.focus());
      } catch {
        setError("Couldn’t reach the AI. Check your connection and try again.");
      }
    });
  }

  return (
    <div className="min-w-0">
      <button
        ref={triggerRef}
        type="button"
        className={`${FLAT_BUTTON} -mx-3`}
        aria-expanded={open}
        aria-controls={open ? regionId : undefined}
        disabled={spent && !open}
        title={spent ? usageText(usage, "AI edits", LIMIT_MESSAGE) : undefined}
        onClick={() => (open && !pending ? close() : run())}
      >
        {pending ? <Spinner /> : <Icon icon={MagicWand01Icon} size={18} aria-hidden="true" />}
        {pending ? "Improving…" : open ? "Hide suggestions" : "Improve"}
      </button>
      {open ? (
        <div
          ref={regionRef}
          id={regionId}
          aria-labelledby={headingId}
          aria-busy={pending || undefined}
          role="region"
          className="mt-2 rounded-well bg-paper p-3 shadow-paper ring-1 ring-line sm:p-4"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close();
            }
          }}
        >
          <h3 id={headingId} tabIndex={-1} className="text-ui font-bold text-ink">
            Rewrites for this bullet
          </h3>
          <div aria-live="polite" className="mt-2">
            {pending ? (
              <p className="flex items-center gap-2 text-meta text-ink-2">
                <Spinner size={16} />
                Writing three versions…
              </p>
            ) : error ? (
              <ErrorNotice announce={false}>{error}</ErrorNotice>
            ) : options && options.length ? (
              <ol className="divide-y divide-line">
                {options.map((option, index) => (
                  <li key={index} className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1">
                    <p className="text-body leading-relaxed text-ink">
                      <span className="sr-only">Option {index + 1}: </span>
                      <MarkedText text={option.text} checkNumbers={option.checkNumbers} />
                    </p>
                    <CheckThis numbers={option.checkNumbers} />
                    {option.placeholders.length ? (
                      <p className="text-meta text-ink-2">Fill in the highlighted blank before you send this resume.</p>
                    ) : null}
                    <button
                      type="button"
                      className={`${FLAT_BUTTON} -mx-3 self-start`}
                      onClick={() => {
                        onPick(option.text);
                        close();
                      }}
                    >
                      Use this
                      <span className="sr-only"> rewrite (option {index + 1})</span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : options ? (
              <p className="text-meta text-ink-2">The AI had nothing better to offer for this bullet. It may already be strong.</p>
            ) : null}
          </div>
          {!pending ? (
            <div className="mt-2 flex flex-wrap gap-1 border-t border-line pt-2">
              {error && !spent ? (
                <button type="button" className={FLAT_BUTTON} onClick={run}>
                  Try again
                </button>
              ) : null}
              <button type="button" className={QUIET_BUTTON} onClick={close}>
                Keep my version
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
