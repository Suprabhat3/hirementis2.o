"use client";

import { useActionState, useEffect, useRef } from "react";

import { FormNotice } from "@/components/auth/fields";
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
  return state.success ? <FormNotice tone="success">{state.success}</FormNotice> : null;
}

export function ActionForm({ action, label, pendingLabel, primary = false }: {
  action: FormAction;
  label: string;
  pendingLabel: string;
  primary?: boolean;
}) {
  const [state, submit, pending] = useActionState(action, {});

  return (
    <form action={submit} className="flex flex-col items-start gap-3">
      <ActionMessage state={state} />
      <button type="submit" className={`btn ${primary ? "btn-pine" : "btn-clay"}`} disabled={pending} aria-busy={pending || undefined}>
        {pending ? pendingLabel : label}
      </button>
    </form>
  );
}
