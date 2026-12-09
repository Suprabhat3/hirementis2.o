"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";

import { submitQuiz } from "@/modules/learning/actions";
import type { GradeFeedback, QuizQuestion } from "@/modules/learning/types";

import { awardSentence, XpToast } from "@/components/gamification/xp-toast";

import { ActionMessage } from "./action-form";
import { GradePanel } from "./grade-panel";

type QuizFeedback = Extract<GradeFeedback, { kind: "quiz" }>;

export function QuizForm({ taskId, itemHref, questions, lastGrade, canSubmit }: {
  taskId: string;
  itemHref: string;
  questions: QuizQuestion[];
  lastGrade: QuizFeedback | null;
  canSubmit: boolean;
}) {
  const [state, submit, pending] = useActionState(submitQuiz.bind(null, taskId), {});
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [dismissed, setDismissed] = useState<QuizFeedback | null>(null);
  const [showLastGrade, setShowLastGrade] = useState(true);
  const firstAnswer = useRef<HTMLInputElement>(null);
  const focusFirstAnswer = useRef(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const result = state.feedback?.kind === "quiz" ? state.feedback : showLastGrade || !canSubmit ? lastGrade : null;
  const feedback = canSubmit && result === dismissed ? null : result;
  // Focus moves to the result heading after grading, and that heading carries
  // the score and the XP: no separate status message competes with it.
  const award = state.award && feedback === state.feedback ? state.award : undefined;

  useEffect(() => {
    if (state.feedback && feedback) resultHeading.current?.focus();
    if (!feedback && focusFirstAnswer.current) {
      firstAnswer.current?.focus();
      focusFirstAnswer.current = false;
    }
  }, [state.feedback, feedback]);

  if (!questions.length) return <p className="text-ink-2">This quiz has no questions to answer.</p>;

  return (
    <div className="flex flex-col gap-5">
      {feedback ? (
        <>
          <GradePanel feedback={feedback} headingRef={resultHeading} awardText={award ? awardSentence(award) : undefined} />
          {award ? <XpToast award={award} /> : null}
          {canSubmit ? (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn btn-clay"
                onClick={() => {
                  focusFirstAnswer.current = true;
                  setDismissed(feedback);
                  setShowLastGrade(false);
                  setAnswers({});
                }}
              >
                Try again
              </button>
              <Link href={itemHref} className="quiet-link inline-flex min-h-11 items-center">Back to item</Link>
            </div>
          ) : null}
        </>
      ) : canSubmit ? (
        <form action={submit} className="flex flex-col items-start gap-6">
          <p className="text-ink-2">Choose one answer for each question.</p>
          {questions.map((question, questionIndex) => (
            <fieldset key={question.id} disabled={pending} className="w-full min-w-0 rounded-paper bg-paper px-4 pt-3 pb-4 shadow-paper sm:px-6">
              <legend className="rounded bg-paper px-2 text-body font-bold wrap-anywhere text-ink">
                <span className="tabular-nums">{questionIndex + 1}. </span>{question.prompt}
              </legend>
              <div className="flex flex-col gap-1">
                {question.choices.map((choice, choiceIndex) => (
                  <label key={choice.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-well px-3 py-2 wrap-anywhere text-ink-2 hover:bg-paper-tint has-checked:bg-mint-wash has-checked:text-pine-ink">
                    <input
                      ref={questionIndex === 0 && choiceIndex === 0 ? firstAnswer : undefined}
                      type="radio"
                      name={`answer-${question.id}`}
                      value={choice.id}
                      required
                      checked={answers[question.id] === choice.id}
                      onChange={() => setAnswers((current) => ({ ...current, [question.id]: choice.id }))}
                      className="size-4 shrink-0"
                    />
                    <span className="min-w-0">{choice.text}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <ActionMessage state={state} />
          <button type="submit" disabled={pending} aria-busy={pending || undefined} className="btn btn-pine">
            {pending ? "Checking answers…" : "Submit quiz"}
          </button>
        </form>
      ) : (
        <ol aria-label="Quiz questions" className="flex list-decimal flex-col gap-4 rounded-paper bg-paper p-5 pl-10 shadow-paper sm:p-6 sm:pl-12 marker:font-semibold marker:text-ink-2">
          {questions.map((question) => (
            <li key={question.id}>
              <h2 className="font-semibold wrap-anywhere text-ink">{question.prompt}</h2>
              <ul className="mt-1 list-disc pl-5 wrap-anywhere text-ink-2">
                {question.choices.map((choice) => <li key={choice.id}>{choice.text}</li>)}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
