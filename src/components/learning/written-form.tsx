"use client";

import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";

import { GuidedPanel, useGuide } from "@/components/ui/guided-panel";
import { GRADING } from "@/modules/learning/config";
import type { GradeFeedback, LearningActionState } from "@/modules/learning/types";

import { awardSentence, XpToast } from "@/components/gamification/xp-toast";

import { ActionMessage } from "./action-form";
import { GradePanel } from "./grade-panel";

export function WrittenForm({
  action,
  brief,
  lastGrade,
  canSubmit,
  writeUp = false,
  children,
}: {
  action: (previous: LearningActionState, form: FormData) => Promise<LearningActionState>;
  lastGrade: Extract<GradeFeedback, { kind: "ai" }> | null;
  canSubmit: boolean;
  writeUp?: boolean;
  brief: ReactNode;
  children?: ReactNode;
}) {
  const [state, submit, pending] = useActionState(action, {});
  const [answer, setAnswer] = useState("");
  const guide = useGuide();
  const reviewing = guide.page === 2;
  const labels = ["Your brief", writeUp ? "Project write-up" : "Your answer", "Before you submit"];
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
      {canSubmit ? (
        <form
          action={submit}
          onSubmit={(e) => {
            if (!reviewing) e.preventDefault();
          }}
        >
          <GuidedPanel
            guide={guide}
            labels={labels}
            disabled={pending}
            next={writeUp ? "Start write-up" : "Write your answer"}
            action={
              reviewing ? (
                <button
                  key="submit"
                  type="submit"
                  className="btn btn-pine"
                  disabled={pending}
                  aria-busy={pending || undefined}
                >
                  {pending ? "Reviewing…" : writeUp ? "Submit project" : "Submit for review"}
                </button>
              ) : guide.page === 1 ? (
                <button type="button" className="btn btn-pine" disabled={!answer.trim()} onClick={() => guide.go(2)}>
                  Review draft
                </button>
              ) : undefined
            }
          >
            {guide.page === 0 ? (
              brief
            ) : (
              <details key={guide.page} className="rounded-well bg-paper-tint px-4 open:pb-4">
                <summary className="cursor-pointer py-3 font-semibold text-pine-ink">Check the brief</summary>
                {brief}
              </details>
            )}
            {guide.page === 1 && (
              <div className="flex flex-col gap-2">
                <label htmlFor={answerId} className="field-label">
                  {writeUp ? "What did you build and how did you test it?" : "Explain your approach in your own words."}
                </label>
                <textarea
                  id={answerId}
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
            )}
            {reviewing && (
              <>
                <input type="hidden" name="answer" value={answer} />
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold">Your draft</h3>
                    <button
                      type="button"
                      className="quiet-link min-h-11 cursor-pointer"
                      disabled={pending}
                      onClick={() => guide.go(1)}
                    >
                      Edit draft
                    </button>
                  </div>
                  <p className="leading-relaxed whitespace-pre-wrap wrap-anywhere">{answer}</p>
                </div>
                {children && (
                  <fieldset className="min-w-0 space-y-5" disabled={pending}>
                    {children}
                  </fieldset>
                )}
                <ActionMessage state={state} />
              </>
            )}
          </GuidedPanel>
        </form>
      ) : (
        <div className="rounded-paper bg-paper p-6 shadow-paper">{brief}</div>
      )}
      {/* Focus moves to the result heading, which reads the score and the XP. */}
      {feedback ? (
        <GradePanel
          feedback={feedback}
          headingRef={resultHeading}
          awardText={award ? awardSentence(award) : undefined}
        />
      ) : null}
      {award ? <XpToast award={award} /> : null}
    </>
  );
}
