"use client";

import { useActionState, useEffect, useRef } from "react";

import { FormNotice } from "@/components/auth/fields";
import { XpToast } from "@/components/gamification/xp-toast";
import type { LearningActionState } from "@/modules/learning/types";

type FormAction = (previous: LearningActionState, form: FormData) => Promise<LearningActionState>;

export function ActionMessage({ state }: { state: LearningActionState }) {
  const errorBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) errorBox.current?.focus();
  }, [state]);

  if (state.error) {
    return (
      <div ref={errorBox} tabIndex={-1} className="rounded-well">
        <FormNotice tone="error">{state.error}</FormNotice>
      </div>
    );
  }
  if (!state.success) return null;
  return (
    <>
      <FormNotice tone="success">{state.success}</FormNotice>
      {state.award ? <XpToast award={state.award} /> : null}
    </>
  );
}

/**
 * `done` hides the form once the server says the work is finished, but keeps a
 * just-finished result (and its XP) on screen after the page refreshes.
 */
export function ActionForm({ action, label, pendingLabel, primary = false, done = false }: {
  action: FormAction;
  label: string;
  pendingLabel: string;
  primary?: boolean;
  done?: boolean;
}) {
  const [state, submit, pending] = useActionState(action, {});
  if (done && !state.success) return null;

  return (
    <form action={submit} className="flex flex-col items-start gap-3">
      <ActionMessage state={state} />
      {state.success ? null : (
        <button type="submit" className={`btn ${primary ? "btn-pine" : "btn-clay"}`} disabled={pending} aria-busy={pending || undefined}>
          {pending ? pendingLabel : label}
        </button>
      )}
    </form>
  );
}
