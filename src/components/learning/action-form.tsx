"use client";

import { useActionState, useEffect, useRef } from "react";

import { FormNotice } from "@/components/auth/fields";
import { awardSentence, XpToast } from "@/components/gamification/xp-toast";
import type { LearningActionState } from "@/modules/learning/types";

type FormAction = (previous: LearningActionState, form: FormData) => Promise<LearningActionState>;

export function ActionMessage({ state }: { state: LearningActionState }) {
  const errorBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) errorBox.current?.focus();
  }, [state]);

  const success = state.error ? null : state.success;
  return (
    <>
      {state.error ? (
        <div ref={errorBox} tabIndex={-1} className="rounded-well">
          <FormNotice tone="error">{state.error}</FormNotice>
        </div>
      ) : null}
      {/*
        One polite region, mounted from the start and empty until the work is
        done, so the success line and its XP are read once, as one sentence.
        The notice and the toast inside it are visuals and don't announce on
        their own. Empty, it's taken out of the flow so it adds no gap.
      */}
      <div role="status" className="flex flex-col items-start gap-3 empty:absolute">
        {success ? (
          <>
            <FormNotice tone="success" announce={false}>
              {success}
              {state.award ? <span className="sr-only"> {awardSentence(state.award)}</span> : null}
            </FormNotice>
            {state.award ? <XpToast award={state.award} /> : null}
          </>
        ) : null}
      </div>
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
