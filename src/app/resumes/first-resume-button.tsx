"use client";

import { AlertCircleIcon, ArrowRight02Icon, Loading03Icon } from "@hugeicons/core-free-icons";
import { useActionState } from "react";

import { Icon } from "@/components/ui/icon";
import { createFirstResume, type CreateResumeState } from "@/modules/resumes/actions";

/** The empty state's one button: a resume from the profile with the Modern template, opened in the editor. */
export function FirstResumeButton() {
  const [state, action, pending] = useActionState<CreateResumeState, FormData>(() => createFirstResume(), { error: null });
  return (
    <form action={action} className="flex flex-col items-center gap-3 sm:items-start">
      <button type="submit" aria-busy={pending || undefined} className="btn btn-pine">
        {pending ? <Icon icon={Loading03Icon} size={20} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
        {pending ? "Making your resume…" : "Make my resume"}
        {pending ? null : <Icon icon={ArrowRight02Icon} size={20} aria-hidden="true" />}
      </button>
      {state.error ? (
        <p role="alert" className="flex items-start gap-1.5 text-sm font-medium text-copper-ink">
          <Icon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
