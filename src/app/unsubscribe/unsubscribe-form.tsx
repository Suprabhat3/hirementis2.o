"use client";

import { useActionState } from "react";

import { FormNotice } from "@/components/auth/fields";
import { confirmUnsubscribe } from "@/modules/gamification/actions";

export function UnsubscribeForm({ token }: { token: string }) {
  const [state, submit, pending] = useActionState(confirmUnsubscribe.bind(null, token), {});

  if (state.done) {
    return <FormNotice tone="success">Done. You won’t get streak reminders any more.</FormNotice>;
  }
  return (
    <form action={submit} className="flex flex-col items-start gap-4">
      {state.error ? <FormNotice tone="error">{state.error}</FormNotice> : null}
      <button type="submit" className="btn btn-pine" disabled={pending || !token} aria-busy={pending || undefined}>
        {pending ? "Saving…" : "Stop streak reminders"}
      </button>
      {!token ? <p className="text-ink-2">This link is missing its code. Use the link in the latest reminder email.</p> : null}
    </form>
  );
}
