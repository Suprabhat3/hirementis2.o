"use client";

import { GuidedPanel, useGuide } from "@/components/ui/guided-panel";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";

import { submitQuiz } from "@/modules/learning/actions";
import type { GradeFeedback, QuizQuestion } from "@/modules/learning/types";

import { awardSentence, XpToast } from "@/components/gamification/xp-toast";

import { ActionMessage } from "./action-form";
import { GradePanel } from "./grade-panel";

type QuizFeedback = Extract<GradeFeedback, { kind: "quiz" }>;

export function QuizForm({
  taskId,
  itemHref,
  questions,
  lastGrade,
  canSubmit,
}: {
  taskId: string;
  itemHref: string;
  questions: QuizQuestion[];
  lastGrade: QuizFeedback | null;
  canSubmit: boolean;
}) {
  const [state, submit, pending] = useActionState(submitQuiz.bind(null, taskId), {});
  const guide = useGuide();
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

  const question = questions[guide.page];
  const reviewing = guide.page === questions.length;
  const answered = questions.filter((q) => q.choices.some((c) => answers[q.id] === c.id)).length;
  const nextPage = answered === questions.length ? questions.length : guide.page + 1;
  const labels = [...questions.map((_, i) => `Question ${i + 1} of ${questions.length}`), "Review your answers"];
  return (
    <div className="flex flex-col gap-5">
      {feedback ? (
        <>
          <GradePanel
            feedback={feedback}
            headingRef={resultHeading}
            awardText={award ? awardSentence(award) : undefined}
          />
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
                  guide.go(0);
                }}
              >
                Try again
              </button>
              <Link href={itemHref} className="quiet-link inline-flex min-h-11 items-center">
                Back to module
              </Link>
            </div>
          ) : null}
        </>
      ) : canSubmit ? (
        <form
          action={submit}
          onSubmit={(e) => {
            if (!reviewing) e.preventDefault();
          }}
        >
          <GuidedPanel
            guide={guide}
            labels={labels}
            status={`${answered} answered`}
            disabled={pending}
            action={
              reviewing ? (
                <button
                  key="submit"
                  type="submit"
                  className="btn btn-pine"
                  disabled={pending || answered !== questions.length}
                  aria-busy={pending || undefined}
                >
                  {pending ? "Checking answers…" : "Submit quiz"}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-pine"
                  disabled={!answers[question.id]}
                  onClick={() => guide.go(nextPage)}
                >
                  {nextPage === questions.length ? "Review answers" : "Next question"}
                </button>
              )
            }
          >
            {reviewing ? (
              <>
                <p className="text-ink-2">Select any answer to change it before you submit.</p>
                <ol className="divide-y divide-line">
                  {questions.map((q, i) => (
                    <li key={q.id}>
                      <input type="hidden" name={`answer-${q.id}`} value={answers[q.id]} />
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => guide.go(i)}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-well p-3 text-left hover:bg-paper-tint"
                      >
                        <span className="min-w-0 wrap-anywhere">
                          <strong>
                            {i + 1}. {q.prompt}
                          </strong>
                          <span className="mt-1 block text-pine-ink">
                            {q.choices.find((c) => c.id === answers[q.id])?.text}
                          </span>
                        </span>
                        <span className="quiet-link">Edit</span>
                      </button>
                    </li>
                  ))}
                </ol>
                <ActionMessage state={state} />
              </>
            ) : (
              <fieldset key={question.id} className="min-w-0">
                <legend className="mb-5 text-lede leading-snug font-bold wrap-anywhere">{question.prompt}</legend>
                <div className="space-y-3">
                  {question.choices.map((choice, i) => (
                    <label
                      key={choice.id}
                      className="flex min-h-14 cursor-pointer items-center gap-3 rounded-well border border-line px-4 py-3 text-ink-2 hover:bg-paper-tint has-checked:border-pine has-checked:bg-mint-wash has-checked:text-pine-ink"
                    >
                      <input
                        ref={i === 0 ? firstAnswer : undefined}
                        type="radio"
                        name={`answer-${question.id}`}
                        value={choice.id}
                        checked={answers[question.id] === choice.id}
                        onChange={() => setAnswers((current) => ({ ...current, [question.id]: choice.id }))}
                        className="size-5 shrink-0 accent-pine"
                      />
                      <span className="min-w-0 wrap-anywhere">{choice.text}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </GuidedPanel>
        </form>
      ) : (
        <ol
          aria-label="Quiz questions"
          className="flex list-decimal flex-col gap-4 rounded-paper bg-paper p-5 pl-10 shadow-paper sm:p-6 sm:pl-12 marker:font-semibold marker:text-ink-2"
        >
          {questions.map((question) => (
            <li key={question.id}>
              <h2 className="font-semibold wrap-anywhere text-ink">{question.prompt}</h2>
              <ul className="mt-1 list-disc pl-5 wrap-anywhere text-ink-2">
                {question.choices.map((choice) => (
                  <li key={choice.id}>{choice.text}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
