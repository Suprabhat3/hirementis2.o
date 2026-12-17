"use client";

import { Add01Icon, AlertCircleIcon, Cancel01Icon, Loading03Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useActionState, useEffect, useId, useRef, useState } from "react";

import { ResumeThumbnail } from "@/components/resume/resume-thumbnail";
import { Icon } from "@/components/ui/icon";
import { createResume, type CreateResumeState } from "@/modules/resumes/actions";
import { RESUME_LIMITS, TEMPLATES } from "@/modules/resumes/config";
import { DEFAULT_DESIGN, TEMPLATE_KEYS, defaultPaper, type TemplateKey } from "@/modules/resumes/content";
import { SAMPLE_CONTENT } from "@/modules/resumes/sample";

import "./new-resume-dialog.css";

type Start = "profile" | "copy" | "blank";

const STARTS: { value: Start; label: string; description: string }[] = [
  { value: "profile", label: "My profile", description: "Your experience, education, projects and skills, ready to edit. Recommended." },
  { value: "copy", label: "A copy of a resume", description: "Start from one you've already made." },
  { value: "blank", label: "Blank", description: "Only your name and contact details." },
];

/** A choice row: flat on paper, Mint Wash with a pine check when chosen. */
const CHOICE =
  "flex cursor-pointer items-start gap-3 rounded-well border border-line px-3.5 py-3 transition-colors hover:bg-paper-tint has-[input:checked]:border-pine has-[input:checked]:bg-mint-wash has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-pine";

function Check({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border ${on ? "border-pine bg-pine text-paper" : "border-line-strong bg-paper"}`}>
      {on ? <Icon icon={Tick02Icon} size={14} /> : null}
    </span>
  );
}

/**
 * "New resume" (docs/RESUME_BUILDER_PLAN.md § 4.1): where to start, which
 * template (shown as real pages of sample content), and a title. Posts to
 * createResume, which opens the editor.
 */
export function NewResumeDialog({
  defaultTitle,
  copies,
  disabledReason,
  openOnLoad = false,
}: {
  defaultTitle: string;
  copies: { id: string; title: string }[];
  /** Set when no more resumes can be made; the button explains instead of opening. */
  disabledReason: string | null;
  /** Open straight away, for "New resume" in the header's Resume menu (`/resumes?new=1`). */
  openOnLoad?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState<CreateResumeState, FormData>(createResume, { error: null });
  const [start, setStart] = useState<Start>("profile");
  const [template, setTemplate] = useState<TemplateKey>("modern");
  const [paper, setPaper] = useState<"A4" | "LETTER">("A4");
  const titleId = useId();
  const errorId = useId();

  function open() {
    // The browser's language decides the paper: Letter in the US and Canada.
    setPaper(defaultPaper(navigator.language));
    dialogRef.current?.showModal();
  }

  useEffect(() => {
    if (!openOnLoad) return;
    // Drop ?new=1 so a reload or Back doesn't open it again.
    window.history.replaceState(window.history.state, "", window.location.pathname);
    if (disabledReason) return;
    dialogRef.current?.showModal();
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className="flex flex-col items-start gap-2 sm:items-end">
        <button type="button" onClick={open} disabled={Boolean(disabledReason)} aria-describedby={disabledReason ? `${titleId}-limit` : undefined} className="btn btn-pine">
          <Icon icon={Add01Icon} size={20} aria-hidden="true" />
          New resume
        </button>
        {disabledReason ? (
          <p id={`${titleId}-limit`} className="max-w-[36ch] text-meta text-ink-2 sm:text-right">
            {disabledReason}
          </p>
        ) : null}
      </div>

      <dialog ref={dialogRef} aria-labelledby={titleId} className="hm-new-resume">
        <form action={action} className="flex flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-line px-6 pt-6 pb-4">
            <div>
              <h2 id={titleId} className="font-display text-title leading-tight font-bold tracking-[-0.015em] text-ink">
                New resume
              </h2>
              <p className="mt-1 text-meta text-ink-2">You can change the template and everything on it later.</p>
            </div>
            <button type="button" onClick={() => dialogRef.current?.close()} className="-mt-1 -mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-chip px-3 text-ui font-semibold text-ink-2 hover:bg-paper-tint hover:text-ink">
              <Icon icon={Cancel01Icon} size={18} aria-hidden="true" />
              Close
            </button>
          </header>

          <div className="flex flex-col gap-7 overflow-y-auto px-6 py-6">
            <fieldset>
              <legend className="field-label mb-2">Start from</legend>
              <div className="flex flex-col gap-2">
                {STARTS.map((option) => {
                  const unavailable = option.value === "copy" && copies.length === 0;
                  return (
                    <label key={option.value} className={`${CHOICE} ${unavailable ? "pointer-events-none opacity-60" : ""}`}>
                      <input type="radio" name="start" value={option.value} checked={start === option.value} disabled={unavailable} onChange={() => setStart(option.value)} className="sr-only" />
                      <Check on={start === option.value} />
                      <span className="min-w-0">
                        <span className="block text-ui font-semibold text-ink">{option.label}</span>
                        <span className="block text-meta text-ink-2">{unavailable ? "You don’t have a resume to copy yet." : option.description}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {start === "copy" && copies.length ? (
                <div className="mt-3 flex flex-col gap-1">
                  <label htmlFor={`${titleId}-copy`} className="field-label">
                    Resume to copy
                  </label>
                  <select id={`${titleId}-copy`} name="copyOf" defaultValue={copies[0].id} className="field-input min-h-11 px-3.5 text-ui">
                    {copies.map((copy) => (
                      <option key={copy.id} value={copy.id}>
                        {copy.title}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </fieldset>

            <fieldset>
              <legend className="field-label mb-2">Template</legend>
              <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-1">
                {TEMPLATE_KEYS.map((key) => (
                  <label key={key} className={`${CHOICE} flex-col items-stretch gap-2.5 p-2.5`}>
                    <input type="radio" name="templateKey" value={key} checked={template === key} onChange={() => setTemplate(key)} className="sr-only" />
                    <span className="block rounded-chip bg-sunken p-2 max-sm:hidden">
                      <ResumeThumbnail
                        snapshot={{ templateKey: key, design: DEFAULT_DESIGN, content: SAMPLE_CONTENT }}
                        label={`Sample page in the ${TEMPLATES[key].label} template`}
                        className="w-full"
                      />
                    </span>
                    <span className="flex items-start gap-2">
                      <Check on={template === key} />
                      <span className="min-w-0">
                        <span className="block text-ui font-semibold text-ink">{TEMPLATES[key].label}</span>
                        <span className="block text-label leading-snug text-ink-2">{TEMPLATES[key].description}</span>
                      </span>
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-2 text-sm text-ink-3">Pages above show sample content.</p>
            </fieldset>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${titleId}-title`} className="field-label">
                Title
              </label>
              <input
                id={`${titleId}-title`}
                name="title"
                required
                defaultValue={defaultTitle}
                maxLength={RESUME_LIMITS.titleChars}
                aria-describedby={`${titleId}-title-hint`}
                className="field-input min-h-12 px-4 text-body"
              />
              <p id={`${titleId}-title-hint`} className="text-sm text-ink-3">
                Only you see this. It tells your resumes apart, e.g. “Backend roles” or “Razorpay”.
              </p>
            </div>
            <input type="hidden" name="paper" value={paper} />

            {state.error ? (
              <p id={errorId} role="alert" className="flex items-start gap-2 rounded-well border-2 border-copper bg-copper-wash px-4 py-3 text-ui text-copper-ink">
                <Icon icon={AlertCircleIcon} size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
                {state.error}
              </p>
            ) : null}
          </div>

          <footer className="flex flex-col-reverse gap-3 border-t border-line px-6 py-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => dialogRef.current?.close()} className="btn btn-clay">
              Cancel
            </button>
            <button type="submit" aria-busy={pending || undefined} aria-describedby={state.error ? errorId : undefined} className="btn btn-pine">
              {pending ? <Icon icon={Loading03Icon} size={20} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
              {pending ? "Making your resume…" : "Create resume"}
            </button>
          </footer>
        </form>
      </dialog>
    </>
  );
}
