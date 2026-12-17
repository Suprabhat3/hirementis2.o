import type { Ref } from "react";

import type { GradeFeedback, QuizResult } from "@/modules/learning/types";

/**
 * `awardText` is the XP sentence for a just-finished submission. It's read as
 * part of the heading, which gets focus after grading, because the XP toast
 * beside the panel is visual only: one announcement, not three.
 */
export function GradePanel({
  feedback,
  headingRef,
  awardText,
}: {
  feedback: GradeFeedback;
  headingRef?: Ref<HTMLHeadingElement>;
  awardText?: string;
}) {
  const headline = `${feedback.passed ? "Passed" : "Didn’t pass"} · ${Math.round(feedback.score * 10)}/10`;
  return (
    <section
      aria-label="Review results"
      className={`flex min-w-0 flex-col gap-4 rounded-paper p-5 wrap-anywhere sm:p-6 ${feedback.passed ? "bg-mint-wash text-pine-ink" : "bg-copper-wash text-copper-ink"}`}
    >
      <h2
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
        className="text-heading leading-tight font-bold tabular-nums"
      >
        {headline}
        {awardText ? <span className="sr-only">. {awardText}</span> : null}
      </h2>
      {feedback.kind === "quiz" ? <QuizResults questions={feedback.questions} /> : <AiReview grade={feedback.grade} />}
    </section>
  );
}

function QuizResults({ questions }: { questions: QuizResult[] }) {
  return (
    <div>
      <p className="font-semibold">
        {questions.filter((q) => q.correct).length} of {questions.length} correct
      </p>
      <p className="mt-1 text-ui">Open any question to review the explanation.</p>
      <ol className="mt-4 divide-y divide-line rounded-well bg-paper px-4 text-ink">
        {questions.map((question, index) => (
          <li key={question.questionId}>
            <details open={!question.correct} className="py-3">
              <summary className="cursor-pointer font-semibold">
                <span className={question.correct ? "text-pine-ink" : "text-copper-ink"}>
                  {question.correct ? "Correct" : "Revisit"}
                </span>
                <span className="mt-1 block">
                  {index + 1}. {question.prompt}
                </span>
              </summary>
              <p className="mt-3 text-ui text-ink-2">Your answer · {question.selected}</p>
              {!question.correct && (
                <p className="mt-1 font-semibold text-pine-ink">Correct answer · {question.correctAnswer}</p>
              )}
              <p className="mt-3 border-l-4 border-pine pl-3 leading-relaxed">{question.explanation}</p>
            </details>
          </li>
        ))}
      </ol>
    </div>
  );
}

function AiReview({ grade }: { grade: Extract<GradeFeedback, { kind: "ai" }>["grade"] }) {
  return (
    <>
      <p className="leading-relaxed">{grade.summary}</p>
      {grade.strengths.length ? (
        <div>
          <h3 className="font-bold">What you did well</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {grade.strengths.map((strength, index) => (
              <li key={index}>{strength}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {grade.improvements.length ? (
        <div>
          <h3 className="font-bold">What to improve</h3>
          <ul className="mt-1 list-disc space-y-2 pl-5">
            {grade.improvements.map(({ point, how }, index) => (
              <li key={index}>
                <p className="font-semibold">{point}</p>
                <p>{how}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {grade.checklist.length ? (
        <div>
          <h3 className="font-bold">Checklist review</h3>
          <ul className="mt-1 divide-y divide-current/20">
            {grade.checklist.map(({ item, met, note }, index) => (
              <li key={index} className="py-2 last:pb-0">
                <p className="font-semibold">{item}</p>
                <p>
                  {met ? "Met" : "Needs work"}
                  {note ? ` · ${note}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
