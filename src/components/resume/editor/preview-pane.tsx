"use client";

import { AlertCircleIcon, ArrowShrinkIcon, Clock01Icon } from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { ResumePreview } from "@/components/resume/resume-preview";
import { Icon } from "@/components/ui/icon";
import type { VersionSnapshot } from "@/modules/resumes/versions";

import { FlatButton } from "../form/fields";

export type FitState = { kind: "idle" } | { kind: "fitting" } | { kind: "fitted" } | { kind: "too-long"; pages: number };

/**
 * The live preview: the real PDF pages lying in a pressed tray (the desk),
 * with the page count and length advice under them. While an older version
 * is open, a banner above the page says so and offers Restore.
 */
export function PreviewPane({
  snapshot,
  pages,
  onPages,
  recommended,
  fit,
  onFit,
  onAskAi,
  aiBusy,
  viewing,
}: {
  snapshot: VersionSnapshot;
  pages: number | null;
  onPages: (count: number) => void;
  recommended: number;
  fit: FitState;
  onFit: () => void;
  onAskAi: () => void;
  aiBusy: boolean;
  viewing: { label: string; onRestore: () => void; onBack: () => void; restoring: boolean } | null;
}) {
  const tooLong = pages !== null && !viewing && (pages > recommended || pages > 2);
  return (
    <div className="hm-resume-desk flex flex-col gap-3 p-3 sm:p-5">
      {viewing ? (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-well bg-paper-tint px-4 py-2.5 text-meta text-ink ring-1 ring-line-strong">
          <Icon icon={Clock01Icon} size={18} className="shrink-0 text-ink-2" aria-hidden="true" />
          <span className="font-semibold">Viewing {viewing.label}</span>
          <span className="flex flex-wrap items-center gap-x-1">
            <FlatButton size="sm" tone="pine" onClick={viewing.onRestore} disabled={viewing.restoring}>
              {viewing.restoring ? "Restoring…" : "Restore this version"}
            </FlatButton>
            <FlatButton size="sm" onClick={viewing.onBack}>
              Back to current
            </FlatButton>
          </span>
        </div>
      ) : null}

      <ResumePreview snapshot={snapshot} onPages={onPages} className="w-full" />

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
        <p className="text-meta font-semibold text-ink-2 tabular-nums" aria-live="polite">
          {pages === null ? "Preparing the preview…" : pages === 1 ? "1 page" : `${pages} pages`}
        </p>
        {!viewing && pages !== null && pages > 1 ? (
          <FlatButton size="sm" tone="pine" icon={ArrowShrinkIcon} onClick={onFit} disabled={fit.kind === "fitting"}>
            {fit.kind === "fitting" ? "Fitting…" : "Fit to one page"}
          </FlatButton>
        ) : null}
      </div>

      {tooLong ? (
        <Notice>
          {pages! > 2
            ? "Most recruiters read two pages at most. Cut older or weaker points first."
            : "With under 3 years of experience, one page reads best. Try Fit to one page, or trim older points."}
        </Notice>
      ) : null}
      {fit.kind === "too-long" && !viewing ? (
        <Notice>
          <span>Even the tightest layout takes {fit.pages} pages. </span>
          <FlatButton size="sm" tone="pine" onClick={onAskAi} disabled={aiBusy} className="-my-2">
            {aiBusy ? "Asking the AI…" : "Ask AI to shorten it"}
          </FlatButton>
        </Notice>
      ) : null}
    </div>
  );
}

/** A gap notice in Copper (DESIGN.md: copper means a gap), always with an icon and words. */
function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-well bg-copper-wash px-3.5 py-2.5 text-meta text-copper-ink forced-colors:border forced-colors:border-[CanvasText]">
      <Icon icon={AlertCircleIcon} size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1">{children}</p>
    </div>
  );
}
