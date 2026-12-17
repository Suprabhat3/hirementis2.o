"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { Illustration } from "@/components/art/illustration";
import { submitTailorJob, tailorJobStatus, tailorResume } from "@/modules/resumes/ai-actions";
import { RESUME_LIMITS } from "@/modules/resumes/config";
import { pendingReviewKey, type JobOption, type TailorSource, type UsageCount } from "@/modules/resumes/types";

import { ErrorNotice, QUIET_BUTTON, Spinner, TEXTAREA, UsageLine } from "./panel-parts";

const LIMIT_MESSAGE = "You’ve tailored the most resumes you can today. Try again tomorrow.";
const POLL_MS = 2000;
const READ_TIMEOUT_MS = 120_000;
const PASTE = "paste";

type Phase = "choose" | "reading" | "tailoring";

/**
 * "Tailor for a job" (docs/RESUME_BUILDER_PLAN.md § 8). Pick the goal's job,
 * another saved one, or paste a new post. A pasted post is read in the
 * background first (polled every 2 s); then the AI tailors a new copy of the
 * resume, and its changes open for review in that copy's editor. The
 * original resume never changes.
 */
export function TailorDialog({
  resumeId,
  resumeTitle,
  open,
  jobOptions,
  usage,
  beforeStart,
  onClose,
}: {
  resumeId: string;
  resumeTitle: string;
  open: boolean;
  jobOptions: JobOption[];
  usage: UsageCount;
  beforeStart?: () => Promise<boolean>;
  onClose: () => void;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pasteId = useId();
  const usageId = useId();
  const busyNoteId = useId();
  const firstReady = jobOptions.find((job) => job.ready);
  const [choice, setChoice] = useState<string>(firstReady?.id ?? PASTE);
  const [pasted, setPasted] = useState("");
  const [phase, setPhase] = useState<Phase>("choose");
  const [error, setError] = useState<string | null>(null);
  const [closeBlocked, setCloseBlocked] = useState(false);
  // Bumped on close, so a poll or tailor started before it stops quietly.
  const runRef = useRef(0);
  const spent = usage.used >= usage.limit;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function reset() {
    runRef.current += 1;
    setPhase("choose");
    setCloseBlocked(false);
  }

  async function tailor(run: number, jobDescriptionId: string) {
    setPhase("tailoring");
    const result = await tailorResume({ resumeId, jobDescriptionId });
    if (run !== runRef.current) return;
    if (!result.ok) {
      setError(result.error);
      setPhase("choose");
      return;
    }
    try {
      sessionStorage.setItem(pendingReviewKey(result.resumeId), JSON.stringify(result.review));
    } catch {
      // Storage full or blocked: the copy still opens, just without the review waiting in it.
    }
    router.push(`/resumes/${result.resumeId}`);
  }

  async function waitForJob(run: number, jobDescriptionId: string) {
    setPhase("reading");
    const giveUpAt = Date.now() + READ_TIMEOUT_MS;
    while (Date.now() < giveUpAt) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      if (run !== runRef.current) return null;
      const status = await tailorJobStatus(jobDescriptionId);
      if (run !== runRef.current) return null;
      if (status.status === "DONE") return true;
      if (status.status === "FAILED") {
        setError(status.error ?? "We couldn’t read that job description. Check it’s a job post and try again.");
        setPhase("choose");
        return null;
      }
    }
    setError("Reading the job is taking longer than usual. It’s saved, so try again in a few minutes and pick it from your saved jobs.");
    setPhase("choose");
    return null;
  }

  async function start() {
    if (phase !== "choose" || spent) return;
    setError(null);
    let source: TailorSource;
    if (choice === PASTE) {
      const text = pasted.trim();
      if (text.length < 80) {
        setError("Paste the whole job description, including what the role involves and the skills it asks for.");
        return;
      }
      source = { kind: "paste", text };
    } else {
      const job = jobOptions.find((option) => option.id === choice);
      source = job?.fromGoal ? { kind: "goal" } : { kind: "saved", jobDescriptionId: choice };
    }

    const run = ++runRef.current;
    setPhase("reading");
    try {
      if (beforeStart && !(await beforeStart())) {
        setError("Your latest edits aren’t saved yet, so tailoring didn’t start. Try again in a moment.");
        setPhase("choose");
        return;
      }
      const submitted = await submitTailorJob(resumeId, source);
      if (run !== runRef.current) return;
      if (!submitted.ok) {
        setError(submitted.error);
        setPhase("choose");
        return;
      }
      if (!submitted.ready && !(await waitForJob(run, submitted.jobDescriptionId))) return;
      await tailor(run, submitted.jobDescriptionId);
    } catch {
      if (run !== runRef.current) return;
      setError("Couldn’t reach the server. Check your connection and try again.");
      setPhase("choose");
    }
  }

  const working = phase !== "choose";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={working ? busyNoteId : undefined}
      className="m-auto max-h-[calc(100dvh-32px)] w-[min(560px,calc(100vw-32px))] rounded-paper border border-line bg-paper p-6 text-ink shadow-paper backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-ink/30 sm:p-7 [&:modal]:overscroll-contain forced-colors:border-[CanvasText]"
      onCancel={(event) => {
        // Once the AI is writing the copy, closing wouldn't stop it; say so instead.
        if (phase === "tailoring") {
          event.preventDefault();
          setCloseBlocked(true);
        }
      }}
      onClose={() => {
        reset();
        onClose();
      }}
    >
      <h1 id={titleId} className="font-display text-title leading-tight font-bold tracking-[-0.015em] text-balance">
        Tailor for a job
      </h1>
      <p className="mt-2 text-body leading-relaxed text-ink-2">
        This makes a new copy of “{resumeTitle}” reworded for the job. Your original stays as it is, and you review every change.
      </p>

      {working ? (
        <div className="mt-6 flex flex-col items-center gap-4 text-center" aria-live="polite">
          <Illustration name="resume-tailor" className="w-56" />
          <p id={busyNoteId} className="flex items-center gap-2 font-semibold text-ink">
            <Spinner />
            {phase === "reading" ? "Reading the job description…" : "Tailoring your copy…"}
          </p>
          <p className="max-w-[44ch] text-meta leading-snug text-ink-2">
            {phase === "reading"
              ? "This usually takes under a minute. You can close this and come back: the job is saved."
              : "This takes up to a minute. Your new resume opens when it’s ready."}
          </p>
          {closeBlocked ? (
            <p role="status" className="text-meta font-semibold text-ink">
              The AI is already writing your copy, so it can’t be stopped now. It’ll open in a moment.
            </p>
          ) : null}
        </div>
      ) : (
        <form
          className="mt-6 flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void start();
          }}
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="field-label mb-1 text-ink">Which job?</legend>
            {jobOptions.map((job) => (
              <JobChoice
                key={job.id}
                value={job.id}
                checked={choice === job.id}
                disabled={!job.ready}
                onChange={setChoice}
                title={job.label}
                meta={job.fromGoal ? "Your current goal" : job.ready ? "Saved job description" : "Still being read. Try again in a minute."}
              />
            ))}
            <JobChoice
              value={PASTE}
              checked={choice === PASTE}
              onChange={setChoice}
              title="Paste a new job description"
              meta="Saved to your account and read in the background. It doesn’t change your goal."
            />
          </fieldset>

          {choice === PASTE ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={pasteId} className="field-label text-ink">
                Job description
              </label>
              <textarea
                id={pasteId}
                autoFocus
                value={pasted}
                rows={8}
                maxLength={RESUME_LIMITS.jobDescriptionChars}
                placeholder="Paste the whole post: the role, what you’d do, and the skills it asks for."
                className={`${TEXTAREA} min-h-44 bg-paper`}
                onChange={(event) => setPasted(event.target.value)}
              />
              <p className="text-meta text-ink-3 tabular-nums">
                {pasted.length.toLocaleString("en-US")} of {RESUME_LIMITS.jobDescriptionChars.toLocaleString("en-US")} characters
              </p>
            </div>
          ) : null}

          {error ? <ErrorNotice>{error}</ErrorNotice> : null}

          <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
            <UsageLine id={usageId} usage={usage} noun="tailored resumes" limitMessage={LIMIT_MESSAGE} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <button type="button" className={`${QUIET_BUTTON} justify-center`} onClick={() => dialogRef.current?.close()}>
                Cancel
              </button>
              <button type="submit" className="btn btn-pine" disabled={spent} aria-describedby={usageId}>
                Tailor a copy
              </button>
            </div>
          </div>
        </form>
      )}

      {working && !closeBlocked ? (
        <div className="mt-6 flex justify-end border-t border-line pt-4">
          <button type="button" className={QUIET_BUTTON} onClick={() => (phase === "tailoring" ? setCloseBlocked(true) : dialogRef.current?.close())}>
            Close
          </button>
        </div>
      ) : null}
    </dialog>
  );
}

function JobChoice({
  value,
  checked,
  disabled,
  title,
  meta,
  onChange,
}: {
  value: string;
  checked: boolean;
  disabled?: boolean;
  title: string;
  meta: string;
  onChange: (value: string) => void;
}) {
  return (
    <label
      className={`flex min-h-14 items-start gap-3 rounded-well px-4 py-3 ring-1 transition-[background-color,box-shadow] duration-150 ${
        disabled
          ? "cursor-not-allowed bg-paper-tint text-ink-3 ring-line"
          : checked
            ? "cursor-pointer bg-mint-wash/60 ring-2 ring-pine"
            : "cursor-pointer bg-paper ring-line-strong/60 hover:bg-paper-tint"
      }`}
    >
      <input
        type="radio"
        name="tailor-job"
        value={value}
        checked={checked}
        disabled={disabled}
        className="mt-1 size-4 shrink-0 accent-pine"
        onChange={() => onChange(value)}
      />
      <span className="min-w-0">
        <span className={`block font-semibold wrap-anywhere ${disabled ? "" : "text-ink"}`}>{title}</span>
        <span className="mt-0.5 block text-meta leading-snug text-ink-2">{meta}</span>
      </span>
    </label>
  );
}
