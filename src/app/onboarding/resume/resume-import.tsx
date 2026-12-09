"use client";

import { useActionState, useEffect, useId, useRef, useState, type DragEvent } from "react";
import { preload } from "react-dom";
import { Upload04Icon } from "@hugeicons/core-free-icons";

import { Illustration } from "@/components/art/illustration";
import type { ArtName } from "@/components/art/manifest";
import { FormNotice, SubmitButton } from "@/components/auth/fields";
import { Icon } from "@/components/ui/icon";
import { finishResumeStep } from "@/modules/onboarding/actions";
import { RESUME_MAX_BYTES } from "@/modules/resume/schemas";
import { RESUME_FAILURE_MESSAGES, type ResumeParseFailure } from "@/modules/resume/status";

type Phase =
  | { name: "idle" }
  | { name: "uploading" }
  | { name: "reading"; uploadId: string }
  | { name: "done"; uploadId: string }
  | { name: "failed"; message: string; art: ArtName };

const POLL_MS = 2000;
/** Stop waiting after ~4 minutes; parsing normally takes under one. */
const MAX_POLLS = 120;

const UPLOAD_ERRORS: Record<string, string> = {
  too_large: "That file is over 4 MB. Export a smaller PDF, or fill in your details by hand.",
  wrong_type: "That isn’t a PDF or Word (.docx) file. Choose one of those, or fill in your details by hand.",
  empty: "That file is empty. Choose your resume file again.",
  rate_limited: "You’ve uploaded several resumes in the last hour. Wait a while, or fill in your details by hand.",
  unavailable: RESUME_FAILURE_MESSAGES.unavailable,
};

function failure(reason: string): Phase {
  if (reason === "unavailable") return { name: "failed", message: RESUME_FAILURE_MESSAGES.unavailable, art: "state-unavailable" };
  if (reason in RESUME_FAILURE_MESSAGES) {
    const key = reason as ResumeParseFailure["reason"];
    return { name: "failed", message: RESUME_FAILURE_MESSAGES[key], art: key === "unknown" ? "state-error" : "import-failed" };
  }
  return { name: "failed", message: UPLOAD_ERRORS[reason] ?? RESUME_FAILURE_MESSAGES.unknown, art: "state-error" };
}

/**
 * Step 2: upload a resume, wait while it's read, then continue to review.
 * Every state offers a way on without a file: "Fill it in by hand", or, when
 * editing a finished profile, "Skip to review" (keeps the saved profile).
 */
export function ResumeImport({ available, editing = false }: { available: boolean; editing?: boolean }) {
  const [phase, setPhase] = useState<Phase>(available ? { name: "idle" } : failure("unavailable"));

  // The reading and done animations appear mid-flow; fetch them early so they don't pop in late.
  if (available) {
    preload("/illustrations/onboarding/import-reading.webp", { as: "image", fetchPriority: "low" });
    preload("/illustrations/onboarding/import-done.webp", { as: "image", fetchPriority: "low" });
  }
  const [dragging, setDragging] = useState(false);
  const inputId = useId();
  const continueRef = useRef<HTMLFormElement>(null);
  // Step 2 is finished either way: by a read resume (its id rides along, so
  // Review starts from it), or by choosing to type.
  const [, continueAction, continuing] = useActionState(
    async (_state: void, formData: FormData) => finishResumeStep(String(formData.get("upload") ?? "") || undefined),
    undefined,
  );
  const skipLabel = editing ? "Skip to review" : "Fill it in by hand";
  const fileRef = useRef<HTMLInputElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  const firstPhase = useRef(true);

  // Each phase swaps out the control that had focus (the file input, "Try
  // another file"), so put focus somewhere useful instead of on the page body.
  // Not on first render: an unavailable import shouldn't grab focus on load.
  useEffect(() => {
    if (firstPhase.current) {
      firstPhase.current = false;
      return;
    }
    if (phase.name === "failed") retryRef.current?.focus();
    else if (phase.name === "idle") fileRef.current?.focus();
    else if (phase.name === "done") continueRef.current?.querySelector("button")?.focus();
  }, [phase.name]);

  // One live region, always mounted, so every change of phase is read out.
  const statusText =
    phase.name === "uploading"
      ? "Uploading your resume…"
      : phase.name === "reading"
        ? "Reading your resume…"
        : phase.name === "done"
          ? "Got it. Your details are ready to check. Taking you there…"
          : phase.name === "failed"
            ? phase.message
            : "";

  // Poll the parse status while reading.
  useEffect(() => {
    if (phase.name !== "reading") return;
    let polls = 0;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;

    const poll = async () => {
      polls += 1;
      try {
        const response = await fetch(`/api/resume-uploads/${phase.uploadId}`, { cache: "no-store" });
        const body = (await response.json()) as { status?: string; reason?: string | null };
        if (stopped) return;
        if (body.status === "DONE") return setPhase({ name: "done", uploadId: phase.uploadId });
        if (body.status === "FAILED") return setPhase(failure(body.reason ?? "unknown"));
      } catch {
        // A dropped request is retried on the next poll.
      }
      if (stopped) return;
      if (polls >= MAX_POLLS) return setPhase(failure("unknown"));
      timer = setTimeout(poll, POLL_MS);
    };

    timer = setTimeout(poll, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [phase]);

  // When reading finishes, move on to review after a short beat.
  useEffect(() => {
    if (phase.name !== "done") return;
    const timer = setTimeout(() => continueRef.current?.requestSubmit(), 1400);
    return () => clearTimeout(timer);
  }, [phase.name]);

  async function upload(file: File) {
    if (file.size > RESUME_MAX_BYTES) return setPhase(failure("too_large"));
    if (!/\.(pdf|docx)$/i.test(file.name)) return setPhase(failure("wrong_type"));

    setPhase({ name: "uploading" });
    const body = new FormData();
    body.set("file", file);
    try {
      const response = await fetch("/api/resume-uploads", { method: "POST", body });
      const result = (await response.json()) as { resumeUploadId?: string; error?: string };
      if (result.resumeUploadId) setPhase({ name: "reading", uploadId: result.resumeUploadId });
      else setPhase(failure(result.error ?? "failed"));
    } catch {
      setPhase(failure("failed"));
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && phase.name === "idle") void upload(file);
  }

  const byHand = (pine: boolean) => (
    <form action={continueAction}>
      {pine ? (
        <SubmitButton pending={continuing} pendingLabel="Opening…">
          {skipLabel}
        </SubmitButton>
      ) : (
        <button
          type="submit"
          className="btn btn-clay w-full sm:w-auto"
          aria-disabled={continuing || undefined}
          aria-busy={continuing || undefined}
          onClick={(event) => {
            if (continuing) event.preventDefault();
          }}
        >
          {continuing ? "Opening…" : skipLabel}
        </button>
      )}
    </form>
  );

  return (
    <div className="flex flex-col gap-6">
      <p role="status" className="sr-only">
        {statusText}
      </p>
      {/* The pressed well everything happens in. It is a drop target when idle. */}
      <div
        onDragOver={(event) => {
          if (phase.name !== "idle") return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex min-h-[360px] flex-col items-center justify-center gap-5 rounded-card bg-sunken px-6 py-8 text-center shadow-clay-press transition-[outline-color] forced-colors:border forced-colors:border-[CanvasText] ${
          dragging ? "outline-3 -outline-offset-8 outline-pine outline-dashed" : "outline-transparent"
        }`}
      >
        {phase.name === "idle" ? (
          <>
            <Illustration name="import-idle" className="max-w-[280px]" />
            <div className="flex flex-col gap-1">
              <p className="font-display text-title leading-tight font-bold tracking-[-0.015em] text-ink">Drop your resume here</p>
              <p className="text-ui text-ink-2">PDF or Word (.docx), up to 4 MB.</p>
            </div>
            <input
              ref={fileRef}
              id={inputId}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only peer"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void upload(file);
              }}
            />
            <label htmlFor={inputId} className="btn btn-pine cursor-pointer peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-pine">
              <Icon icon={Upload04Icon} aria-hidden="true" />
              Upload a resume
            </label>
          </>
        ) : null}

        {phase.name === "uploading" || phase.name === "reading" ? (
          <>
            <Illustration name="import-reading" className="max-w-[280px]" />
            <div className="flex flex-col gap-1">
              <p className="font-display text-title leading-tight font-bold tracking-[-0.015em] text-ink">
                {phase.name === "uploading" ? "Uploading your resume…" : "Reading your resume…"}
              </p>
              <p className="text-ui text-ink-2">This usually takes under a minute. Keep this page open.</p>
            </div>
          </>
        ) : null}

        {phase.name === "done" ? (
          <>
            <Illustration name="import-done" className="max-w-[280px]" />
            <div className="flex flex-col gap-1">
              <p className="font-display text-title leading-tight font-bold tracking-[-0.015em] text-ink">Got it</p>
              <p className="text-ui text-ink-2">Your details are ready to check. Taking you there…</p>
            </div>
            <form ref={continueRef} action={continueAction} className="w-full max-w-[320px]">
              <input type="hidden" name="upload" value={phase.uploadId} />
              <SubmitButton pending={continuing} pendingLabel="Opening…">
                Check my details
              </SubmitButton>
            </form>
          </>
        ) : null}

        {phase.name === "failed" ? (
          <>
            <Illustration name={phase.art} className="max-w-[200px]!" />
            <div className="w-full max-w-[440px] text-left">
              {/* Announced by the status line above, not again here. */}
              <FormNotice tone="error" announce={false}>
                {phase.message}
              </FormNotice>
            </div>
            <div className="flex w-full max-w-[440px] flex-col gap-3 sm:flex-row-reverse">
              <div className="flex-1">{byHand(true)}</div>
              {available ? (
                <button ref={retryRef} type="button" className="btn btn-clay" onClick={() => setPhase({ name: "idle" })}>
                  Try another file
                </button>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      {phase.name === "idle" ? (
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-ui text-ink-2">
            {editing ? "Happy with your saved profile? Go straight to review." : "No resume handy? You can type your details instead."}
          </p>
          {byHand(false)}
        </div>
      ) : null}
    </div>
  );
}
