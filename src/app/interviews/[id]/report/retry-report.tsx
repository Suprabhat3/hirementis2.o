"use client";

import { useActionState } from "react";

import { retryReport } from "@/modules/feedback/actions";

export function RetryReportForm({ sessionId }: { sessionId: string }) {
  const [state, action, pending] = useActionState<{ error: string } | null>(retryReport.bind(null, sessionId), null);
  return (
    <form action={action}>
      <button type="submit" className="btn btn-pine" disabled={pending} aria-busy={pending}>
        {pending ? "Starting…" : "Try again"}
      </button>
      {state?.error ? <p role="alert" className="mt-2 text-sm text-copper-ink">{state.error}</p> : null}
    </form>
  );
}
