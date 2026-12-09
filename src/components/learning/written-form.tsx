"use client";

import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";

import { GRADING } from "@/modules/learning/config";
import type { GradeFeedback, LearningActionState } from "@/modules/learning/types";

import { awardSentence, XpToast } from "@/components/gamification/xp-toast";

import { ActionMessage } from "./action-form";
import { GradePanel } from "./grade-panel";

export function WrittenForm({ action, lastGrade, canSubmit, writeUp = false, children }: {
  action: (previous: LearningActionState, form: FormData) => Promise<LearningActionState>;
  lastGrade: Extract<GradeFeedback, { kind: "ai" }> | null;
  canSubmit: boolean;
  writeUp?: boolean;
  children?: ReactNode;
}) {
  const [state, submit, pending] = useActionState(action, {});
  const [answer, setAnswer] = useState("");
  const answerId = useId();
  const countId = useId();
  const max = writeUp ? GRADING.projectWriteUpMaxChars : GRADING.writtenMaxChars;
  const feedback = state.feedback ?? lastGrade;
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const award = state.award && state.feedback ? state.award : undefined;

  useEffect(() => {
    if (state.feedback) resultHeading.current?.focus();
  }, [state.feedback]);

  return (
    <>
      {canSubmit ? <form action={submit} className="flex flex-col items-start gap-5">
        <fieldset disabled={pending} className="flex w-full min-w-0 flex-col gap-5">
          <legend className="sr-only">Your submission</legend>
          {children}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={answerId} className="field-label">{writeUp ? "Project write-up" : "Your answer"}</label>
            <textarea
              id={answerId}
              name="answer"
              className="field-input min-h-40 resize-y py-3"
              required
              maxLength={max}
              rows={6}
              aria-describedby={countId}
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
            />
            <p id={countId} className="text-right text-meta text-ink-2 tabular-nums">
              {answer.length.toLocaleString("en-US")} of {max.toLocaleString("en-US")} characters
            </p>
          </div>
        </fieldset>
        <ActionMessage state={state} />
        <button type="submit" className="btn btn-pine" disabled={pending} aria-busy={pending || undefined}>
          {pending ? "Reviewing…" : writeUp ? "Submit project" : "Submit for review"}
        </button>
      </form> : null}
      {/* Focus moves to the result heading, which reads the score and the XP. */}
      {feedback ? <GradePanel feedback={feedback} headingRef={resultHeading} awardText={award ? awardSentence(award) : undefined} /> : null}
      {award ? <XpToast award={award} /> : null}
    </>
  );
}
