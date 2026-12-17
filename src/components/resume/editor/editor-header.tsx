"use client";

import {
  AlertCircleIcon,
  Briefcase01Icon,
  Clock01Icon,
  Download04Icon,
  FileVerifiedIcon,
  Loading03Icon,
  RedoIcon,
  Tick02Icon,
  UndoIcon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";

import { Icon } from "@/components/ui/icon";
import { renameResume } from "@/modules/resumes/actions";
import { RESUME_LIMITS } from "@/modules/resumes/config";
import type { ResumeDesign, TemplateKey } from "@/modules/resumes/content";

import { FlatButton } from "../form/fields";
import { DesignMenu, TemplateMenu } from "./design-menu";
import type { SaveStatus } from "./use-resume-editor";

type PanelKey = "history" | "ats";

/**
 * The editor's header: the resume's title (renamed in place), the save
 * status, then the tools. Download PDF is the view's one pine button.
 */
export function EditorHeader({
  resumeId,
  title,
  onTitle,
  status,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  templateKey,
  design,
  onTemplate,
  onDesign,
  openPanel,
  onPanel,
  atsLabel,
  onTailor,
  onDownload,
  downloading,
  locked,
}: {
  resumeId: string;
  title: string;
  onTitle: (title: string) => void;
  status: SaveStatus;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  templateKey: TemplateKey;
  design: ResumeDesign;
  onTemplate: (key: TemplateKey) => void;
  onDesign: (patch: Partial<ResumeDesign>) => void;
  openPanel: string | null;
  onPanel: (panel: PanelKey, trigger: HTMLElement) => void;
  atsLabel: string | null;
  onTailor: (trigger: HTMLElement) => void;
  onDownload: () => void;
  downloading: boolean;
  /** Another tab changed the resume: editing tools are off until reload. */
  locked: boolean;
}) {
  return (
    <header className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <TitleField resumeId={resumeId} title={title} onTitle={onTitle} disabled={locked} />
        <SaveStatusLine status={status} />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <div className="flex items-center" role="group" aria-label="Undo and redo">
          <FlatButton icon={UndoIcon} onClick={onUndo} disabled={!canUndo || locked} label="Undo (Ctrl+Z)">
            Undo
          </FlatButton>
          <FlatButton icon={RedoIcon} onClick={onRedo} disabled={!canRedo || locked} label="Redo (Ctrl+Shift+Z)">
            Redo
          </FlatButton>
        </div>
        <span aria-hidden="true" className="hidden h-6 w-px bg-line-strong/40 sm:block" />
        <div className="flex flex-wrap items-center gap-3">
          <TemplateMenu value={templateKey} onChange={onTemplate} />
          <DesignMenu value={design} onChange={onDesign} />
        </div>
        <span aria-hidden="true" className="hidden h-6 w-px bg-line-strong/40 sm:block" />
        <div className="flex flex-wrap items-center gap-3">
          <ToolButton icon={Clock01Icon} pressed={openPanel === "history"} onClick={(event) => onPanel("history", event.currentTarget)}>
            History
          </ToolButton>
          <ToolButton icon={FileVerifiedIcon} pressed={openPanel === "ats"} onClick={(event) => onPanel("ats", event.currentTarget)}>
            ATS check{atsLabel ? <span className="font-semibold text-ink-2 tabular-nums">· {atsLabel}</span> : null}
          </ToolButton>
          <ToolButton icon={Briefcase01Icon} onClick={(event) => onTailor(event.currentTarget)} disabled={locked}>
            Tailor for a job
          </ToolButton>
        </div>
        <button
          type="button"
          onClick={onDownload}
          aria-busy={downloading || undefined}
          disabled={locked}
          className="btn btn-pine min-h-12 px-6 text-ui sm:ml-auto"
        >
          <Icon icon={downloading ? Loading03Icon : Download04Icon} size={18} className={downloading ? "animate-spin motion-reduce:animate-none" : undefined} aria-hidden="true" />
          {downloading ? "Preparing PDF…" : "Download PDF"}
        </button>
      </div>
    </header>
  );
}

function ToolButton({
  icon,
  pressed,
  onClick,
  disabled,
  children,
}: {
  icon: typeof Clock01Icon;
  pressed?: boolean;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      // An open panel's button stays pressed in, so you can see what it belongs to.
      className={`btn btn-clay min-h-11 px-4 text-ui ${pressed ? "!translate-none !shadow-clay-press" : ""}`}
    >
      <Icon icon={icon} size={18} aria-hidden="true" />
      {children}
    </button>
  );
}

/** The title as a quiet input that looks like a heading; saved on blur or Enter. */
function TitleField({ resumeId, title, onTitle, disabled }: { resumeId: string; title: string; onTitle: (title: string) => void; disabled: boolean }) {
  const [draft, setDraft] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    const next = draft.trim();
    if (next === title) return;
    if (!next) {
      setDraft(title);
      return;
    }
    setSaving(true);
    const result = await renameResume(resumeId, next);
    setSaving(false);
    if (result.ok) {
      setError(null);
      onTitle(result.title ?? next);
    } else {
      setError(result.error);
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <label htmlFor="resume-title" className="sr-only">
        Resume title
      </label>
      <input
        id="resume-title"
        value={draft}
        disabled={disabled}
        maxLength={RESUME_LIMITS.titleChars}
        aria-busy={saving || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "resume-title-error" : "resume-title-hint"}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void save()}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            setDraft(title);
            setError(null);
          }
        }}
        className="-mx-2 w-full max-w-[36ch] min-w-0 rounded-well border border-transparent bg-transparent px-2 py-1 font-display text-[clamp(1.625rem,3vw,2.25rem)] leading-tight font-bold tracking-[-0.025em] text-ink hover:border-line-strong focus-visible:border-line-strong focus-visible:bg-paper"
      />
      {error ? (
        <p id="resume-title-error" className="flex items-center gap-1.5 text-sm font-medium text-copper-ink">
          <Icon icon={AlertCircleIcon} size={16} aria-hidden="true" />
          {error}
        </p>
      ) : (
        <p id="resume-title-hint" className="sr-only">
          Only you see this title. It names the resume in your list and the PDF file stays named after you.
        </p>
      )}
    </div>
  );
}

function SaveStatusLine({ status }: { status: SaveStatus }) {
  if (status === "conflict") return null;
  const error = status === "error";
  const busy = status === "saving" || status === "pending";
  return (
    // Not a live region: it changes every few seconds while typing. Problems are announced separately.
    <p className={`flex items-center gap-1.5 text-meta font-semibold ${error ? "text-copper-ink" : "text-ink-3"}`}>
      <Icon
        icon={error ? AlertCircleIcon : busy ? Loading03Icon : Tick02Icon}
        size={16}
        className={busy ? "animate-spin motion-reduce:animate-none" : undefined}
        aria-hidden="true"
      />
      {error ? "Couldn’t save, retrying" : busy ? "Saving…" : "Saved"}
    </p>
  );
}
