"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";

import { FormNotice } from "@/components/auth/fields";
import type { ReportReason } from "@/generated/prisma/enums";
import { reportProblem } from "@/modules/learning/reports";

import { ActionMessage } from "./action-form";

const reasons = {
  WRONG_ANSWER: "Wrong answer",
  INCORRECT_FACT: "Incorrect fact",
  BROKEN_LINK: "Broken link",
  UNCLEAR: "Unclear",
  OTHER: "Other",
} satisfies Record<ReportReason, string>;

export function ReportProblem({ taskId }: { taskId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  // Set by the form while a report is sending: Escape can't close it then.
  const busy = useRef(false);
  const titleId = useId();

  return (
    <>
      <button
        type="button"
        className="quiet-link min-h-11 self-start"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
          // The form mounts next and focuses Cancel, the choice that changes nothing.
        }}
      >
        Report a problem
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onCancel={(event) => {
          if (busy.current) event.preventDefault();
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overscroll-contain rounded-paper bg-paper p-5 text-ink shadow-paper backdrop:bg-ink/35 sm:p-6 forced-colors:border forced-colors:border-[CanvasText]"
      >
        <h2 id={titleId} className="text-title leading-tight font-bold">Report a problem</h2>
        {open ? (
          <ReportForm
            taskId={taskId}
            close={() => dialog.current?.close()}
            onPending={(pending) => {
              busy.current = pending;
            }}
          />
        ) : null}
      </dialog>
    </>
  );
}

function ReportForm({ taskId, close, onPending }: {
  taskId: string;
  close: () => void;
  onPending: (pending: boolean) => void;
}) {
  const [state, submit, pending] = useActionState(reportProblem.bind(null, taskId), {});
  const noteId = useId();
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const closeButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);

  // Like the rebuild dialog, open on the least destructive choice.
  useEffect(() => {
    cancelButton.current?.focus();
  }, []);

  useEffect(() => {
    onPending(pending);
    return () => onPending(false);
  }, [pending, onPending]);

  useEffect(() => {
    if (state.success) closeButton.current?.focus();
  }, [state.success]);

  if (state.success) {
    return (
      <div className="mt-5 flex flex-col items-start gap-4">
        <FormNotice tone="success">{state.success}</FormNotice>
        <button ref={closeButton} type="button" className="btn btn-clay" onClick={close}>Close</button>
      </div>
    );
  }

  return (
    <form action={submit} className="mt-5 flex flex-col gap-4">
      <fieldset disabled={pending} className="min-w-0">
        <legend className="field-label">What’s the problem?</legend>
        <div className="mt-1 flex flex-col">
          {Object.entries(reasons).map(([value, label]) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-well px-2 py-1.5 hover:bg-paper-tint has-checked:bg-mint-wash has-checked:text-pine-ink">
              <input
                type="radio"
                name="reason"
                value={value}
                required
                checked={reason === value}
                onChange={() => setReason(value)}
                className="size-4 shrink-0"
              />
              {label}
            </label>
          ))}
        </div>
        <div className="mt-4 flex flex-col gap-1.5">
          <label htmlFor={noteId} className="field-label">Note (optional)</label>
          <textarea
            id={noteId}
            name="note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={1000}
            rows={3}
            className="field-input min-h-24 resize-y py-3"
          />
        </div>
      </fieldset>
      <ActionMessage state={state} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-pine" disabled={pending} aria-busy={pending || undefined}>{pending ? "Sending…" : "Send report"}</button>
        <button ref={cancelButton} type="button" className="btn btn-clay" disabled={pending} onClick={close}>Cancel</button>
      </div>
    </form>
  );
}
