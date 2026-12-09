"use client";

import { useActionState, useId, useRef, useState } from "react";
import { ArrowReloadHorizontalIcon } from "@hugeicons/core-free-icons";

import { FormNotice, SubmitButton } from "@/components/auth/fields";
import { Icon } from "@/components/ui/icon";
import { rebuildRoadmap } from "@/modules/roadmap/actions";

import "./rebuild-dialog.css";

/**
 * The "Rebuild my roadmap" button and its confirmation. A rebuild costs a
 * credit, so it always asks first in a native modal <dialog>; the dialog's
 * own form runs rebuildRoadmap, which redirects back to /roadmap on success.
 * `nextCreditOn` is set when no roadmap credits are left: the button is then
 * disabled and says when the next one arrives.
 */
export function RebuildRoadmap({ nextCreditOn }: { nextCreditOn: string | null }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const [state, action, pending] = useActionState(rebuildRoadmap, null);
  // The result that was on screen when the dialog last opened: an error from
  // an earlier try isn't shown again on reopening.
  const [dismissed, setDismissed] = useState<typeof state>(null);
  const error = state && state !== dismissed ? state.message : null;
  const titleId = useId();
  const bodyId = useId();

  return (
    <>
      <div className="flex flex-col items-start gap-3">
        <button
          type="button"
          className="btn btn-clay"
          disabled={Boolean(nextCreditOn)}
          aria-describedby={nextCreditOn ? `${bodyId}-out` : undefined}
          onClick={() => {
            setDismissed(state);
            dialogRef.current?.showModal();
            // Focus the choice that costs nothing. Not autoFocus: React only
            // applies that at mount (or in server HTML), when the dialog is
            // closed, so after a client navigation showModal() would focus the
            // first button, the paid one.
            keepRef.current?.focus();
          }}
        >
          <Icon icon={ArrowReloadHorizontalIcon} size={18} aria-hidden="true" />
          Rebuild my roadmap
        </button>
        {nextCreditOn ? (
          <p id={`${bodyId}-out`} className="text-ui text-ink-2">
            You’ve used your roadmap credit for now. You can rebuild once your next one arrives on{" "}
            <span className="font-semibold text-ink tabular-nums">{nextCreditOn}</span>.
          </p>
        ) : null}
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="hm-rebuild-dialog"
        // Escape can't close it mid-submit, same as "Keep this roadmap".
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <h2 id={titleId} className="text-title leading-tight font-bold tracking-[-0.015em] text-ink">
          Rebuild your roadmap?
        </h2>
        <p id={bodyId} className="mt-2 text-body leading-relaxed text-ink-2">
          We re-plan the modules you haven’t finished from your profile as it is now. Modules you’ve finished stay done.
          This uses 1 roadmap credit, and you can keep using this roadmap until the new one is ready.
        </p>
        <form action={action} className="mt-6 flex flex-col gap-3">
          {error ? <FormNotice tone="error">{error}</FormNotice> : null}
          <SubmitButton pending={pending} pendingLabel="Starting the rebuild…">
            Rebuild for 1 credit
          </SubmitButton>
          <button ref={keepRef} type="button" className="btn btn-clay" disabled={pending} onClick={() => dialogRef.current?.close()}>
            Keep this roadmap
          </button>
        </form>
      </dialog>
    </>
  );
}
