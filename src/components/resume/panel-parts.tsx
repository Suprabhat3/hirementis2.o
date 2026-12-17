import { AlertCircleIcon, Cancel01Icon, Loading03Icon } from "@hugeicons/core-free-icons";
import { Fragment, useId, type ReactNode } from "react";

import { Icon } from "@/components/ui/icon";
import { PLACEHOLDER_PATTERN } from "@/modules/resumes/content";
import type { UsageCount } from "@/modules/resumes/types";

/*
 * Small pieces shared by the editor's side panels (docs/RESUME_BUILDER_PLAN.md
 * § 4.3–4.6). Panels are reading surfaces, so they sit on paper; actions on
 * paper are flat, never raised clay (DESIGN.md › Review).
 */

/** A flat pine-ink text action, 44px tall, for use on paper. */
export const FLAT_BUTTON =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-chip px-3 text-ui font-semibold text-pine-ink transition-colors hover:bg-mint-wash disabled:cursor-not-allowed disabled:text-ink-3 disabled:hover:bg-transparent";

/** The same, quieter: Ink 2 with a Paper Tint hover, for Skip, Close and Cancel. */
export const QUIET_BUTTON =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-chip px-3 text-ui font-semibold text-ink-2 transition-colors hover:bg-paper-tint hover:text-ink disabled:cursor-not-allowed disabled:text-ink-3";

/** A pressed text well on paper, for prompts, answers and edits. */
export const TEXTAREA =
  "field-input block min-h-28 resize-y px-4 py-3 text-body leading-relaxed [field-sizing:content] max-h-80";

/**
 * A side panel's frame: a paper sheet with its own h2 and a "Close" button.
 * The editor places it beside the form (a sheet on phones).
 */
export function PanelShell({
  title,
  intro,
  onClose,
  closeLabel = "Close",
  children,
  footer,
}: {
  title: string;
  intro?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="flex max-h-full min-h-0 min-w-0 flex-col rounded-paper bg-paper text-ink shadow-paper forced-colors:border forced-colors:border-[CanvasText]"
    >
      <header className="flex items-start justify-between gap-3 border-b border-line px-5 pt-5 pb-4 sm:px-6">
        <div className="min-w-0">
          <h2 id={headingId} tabIndex={-1} className="font-display text-title leading-tight font-bold tracking-[-0.015em] text-balance">
            {title}
          </h2>
          {intro ? <div className="mt-1.5 text-meta leading-snug text-ink-2">{intro}</div> : null}
        </div>
        <button type="button" onClick={onClose} className={`${QUIET_BUTTON} -mt-1.5 -mr-2 shrink-0`}>
          <Icon icon={Cancel01Icon} size={18} aria-hidden="true" />
          {closeLabel}
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 [scrollbar-color:var(--line-strong)_transparent] [scrollbar-width:thin] sm:px-6">
        {children}
      </div>
      {footer ? <footer className="border-t border-line px-5 py-4 sm:px-6">{footer}</footer> : null}
    </section>
  );
}

/** An error after an action: Copper Wash, a 2px copper border, Copper Ink (DESIGN.md › Notices). */
export function ErrorNotice({ children, announce = true }: { children: ReactNode; announce?: boolean }) {
  return (
    <div
      role={announce ? "alert" : undefined}
      className="flex items-start gap-2.5 rounded-well border-2 border-copper bg-copper-wash px-4 py-3 text-ui leading-snug font-medium text-copper-ink"
    >
      <Icon icon={AlertCircleIcon} className="mt-px shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A spinning loader with a verb, for buttons and waiting rows. */
export function Spinner({ size = 18 }: { size?: number }) {
  return <Icon icon={Loading03Icon} size={size} className="shrink-0 motion-safe:animate-spin" aria-hidden="true" />;
}

/** "38 of 40 AI edits used today", or the limit message once they're all used. */
export function usageText(usage: UsageCount, noun: string, limitMessage: string) {
  return usage.used >= usage.limit ? limitMessage : `${usage.used} of ${usage.limit} ${noun} used today`;
}

export function UsageLine({ usage, noun, limitMessage, id }: { usage: UsageCount; noun: string; limitMessage: string; id?: string }) {
  const spent = usage.used >= usage.limit;
  return (
    <p id={id} className={`text-meta tabular-nums ${spent ? "font-semibold text-copper-ink" : "text-ink-3"}`}>
      {usageText(usage, noun, limitMessage)}
    </p>
  );
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Text with its placeholders ("[how many users?]") marked in copper, and
 * numbers the AI added marked "Check this". Colour is never the only sign:
 * each mark carries a word for screen readers and a visible underline or label.
 */
export function MarkedText({ text, checkNumbers = [] }: { text: string; checkNumbers?: string[] }) {
  const numbers = [...new Set(checkNumbers.filter(Boolean))].sort((a, b) => b.length - a.length);
  const parts = [PLACEHOLDER_PATTERN.source, ...numbers.map(escapeRegExp)];
  const pattern = new RegExp(`(${parts.join("|")})`, "g");
  const pieces = text.split(pattern);
  return (
    <>
      {pieces.map((piece, index) => {
        if (!piece) return null;
        if (index % 2 === 0) return <Fragment key={index}>{piece}</Fragment>;
        if (piece.startsWith("[")) {
          return (
            <mark key={index} className="rounded-[6px] bg-copper-wash px-1 font-semibold text-copper-ink [box-decoration-break:clone]">
              <span className="sr-only">Fill in: </span>
              {piece}
            </mark>
          );
        }
        return (
          <mark
            key={index}
            className="rounded-[6px] bg-transparent px-0.5 font-semibold text-copper-ink underline decoration-copper decoration-wavy decoration-1 underline-offset-4"
          >
            {piece}
            <span className="sr-only"> (check this number)</span>
          </mark>
        );
      })}
    </>
  );
}

/** "Check this" tag for a change or option whose numbers weren't in what you gave the AI (§ 5.3). */
export function CheckThis({ numbers }: { numbers: string[] }) {
  if (!numbers.length) return null;
  return (
    <p className="flex flex-wrap items-center gap-2 text-meta leading-snug text-copper-ink">
      <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-copper-wash px-2.5 py-0.5 font-semibold">
        <Icon icon={AlertCircleIcon} size={16} aria-hidden="true" />
        Check this
      </span>
      <span>
        {numbers.join(", ")} {numbers.length === 1 ? "wasn’t" : "weren’t"} in what you gave the AI. Keep {numbers.length === 1 ? "it" : "them"} only if true.
      </span>
    </p>
  );
}
