"use client";

import { AlertCircleIcon, Copy01Icon, Delete02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";

import { ResumeThumbnail } from "@/components/resume/resume-thumbnail";
import { Icon } from "@/components/ui/icon";
import { deleteResume, duplicateResume } from "@/modules/resumes/actions";
import type { VersionSnapshot } from "@/modules/resumes/versions";

import { AtsScoreTag } from "./ats-score-tag";

export type ResumeCardData = {
  id: string;
  title: string;
  templateLabel: string;
  tailoredFor: string | null;
  atsScore: number | null;
  edited: { iso: string; label: string };
  snapshot: VersionSnapshot;
};

const ACTION = "inline-flex min-h-11 items-center gap-1.5 rounded-chip px-3 text-ui font-semibold transition-colors";

/**
 * One resume in the list: its first page as it prints, the title (which
 * opens it), what it's built on, and flat actions. The card is clay, so the
 * actions on it are flat, never raised (No Clay-in-Clay).
 */
export function ResumeCard({ resume, canDuplicate }: { resume: ResumeCardData; canDuplicate: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const href = `/resumes/${resume.id}`;

  function duplicate() {
    setError(null);
    startTransition(async () => {
      const result = await duplicateResume(resume.id);
      if (!result.ok) setError(result.error);
    });
  }

  function onDialogClose() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.returnValue !== "delete") return;
    dialog.returnValue = "";
    setError(null);
    startTransition(async () => {
      const result = await deleteResume(resume.id);
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <li className="flex min-w-0 flex-col rounded-card bg-raised p-4 shadow-clay-2 forced-colors:border forced-colors:border-[CanvasText]" aria-busy={pending || undefined}>
      {/* The page lies in a pressed tray, like the editor's preview. */}
      <Link href={href} tabIndex={-1} aria-hidden="true" className="block rounded-tile bg-sunken p-4 shadow-clay-press">
        <ResumeThumbnail snapshot={resume.snapshot} label={`First page of ${resume.title}`} className="mx-auto w-full max-w-[220px]" />
      </Link>
      <div className="mt-4 flex min-w-0 flex-1 flex-col gap-1 px-1">
        <div className="flex items-start justify-between gap-3">
          <h3 id={titleId} className="min-w-0 font-display text-heading leading-tight font-bold">
            <Link href={href} className="wrap-anywhere text-ink hover:text-pine-ink hover:underline hover:underline-offset-3">
              {resume.title}
            </Link>
          </h3>
          {resume.atsScore !== null ? <AtsScoreTag score={resume.atsScore} /> : null}
        </div>
        <p className="text-meta text-ink-2">
          {resume.templateLabel} template
          {resume.tailoredFor ? <> · Tailored for <span className="font-semibold text-ink">{resume.tailoredFor}</span></> : null}
        </p>
        <p className="text-meta text-ink-3">
          Edited <time dateTime={resume.edited.iso}>{resume.edited.label}</time>
        </p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-1 border-t border-line pt-2">
        <Link href={href} className={`${ACTION} text-pine-ink hover:bg-mint-wash`} aria-describedby={titleId}>
          <Icon icon={PencilEdit02Icon} size={18} aria-hidden="true" />
          Open
        </Link>
        <button type="button" onClick={duplicate} disabled={pending || !canDuplicate} aria-describedby={titleId}
          className={`${ACTION} text-ink-2 hover:bg-ground hover:text-ink disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent`}>
          <Icon icon={Copy01Icon} size={18} aria-hidden="true" />
          Duplicate
        </button>
        <button type="button" onClick={() => dialogRef.current?.showModal()} disabled={pending} aria-describedby={titleId}
          className={`${ACTION} text-ink-2 hover:bg-copper-wash hover:text-copper-ink disabled:opacity-60`}>
          <Icon icon={Delete02Icon} size={18} aria-hidden="true" />
          Delete
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 flex items-start gap-1.5 px-1 text-sm font-medium text-copper-ink">
          <Icon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}

      <dialog ref={dialogRef} onClose={onDialogClose} aria-labelledby={`${titleId}-delete`} className="hm-leave-dialog">
        <h2 id={`${titleId}-delete`} className="text-title leading-tight font-bold tracking-[-0.015em] text-ink">
          Delete “{resume.title}”?
        </h2>
        <p className="mt-2 text-body leading-relaxed text-ink-2">
          The resume and all its saved versions are deleted for good. Your profile and your other resumes stay as they are.
        </p>
        <form method="dialog" className="mt-7 flex flex-col gap-3 sm:flex-row-reverse">
          {/* The safe choice is focused first (as in "Leave without saving?"). */}
          <button type="submit" value="keep" autoFocus className="btn btn-pine sm:flex-1">
            Keep it
          </button>
          <button type="submit" value="delete" className="btn btn-clay">
            Delete resume
          </button>
        </form>
      </dialog>
    </li>
  );
}
