"use client";

import { FLAT_ACTION } from "@/components/ui/flat-action";
import { useActionState, useState } from "react";
import { Tick02Icon } from "@hugeicons/core-free-icons";

import { FormNotice, SubmitButton } from "@/components/auth/fields";
import { Icon } from "@/components/ui/icon";
import type { QuickCheckQuestion } from "@/lib/ai/schemas/roadmap";
import { createRoadmap } from "@/modules/roadmap/actions";

/**
 * The quick check and the "Create my roadmap" button, in one form. Every
 * question is optional: a picked tile sends `answer:<questionId>` = choiceId,
 * and "Clear answer" takes it back. With no questions (AI unavailable or
 * rate-limited) it's just the button. `nextCreditOn` is set when no roadmap
 * credits are left: the button is disabled and says when the next one comes.
 */
export function CheckForm({
  questions,
  answers,
  nextCreditOn,
}: {
  questions: QuickCheckQuestion[];
  answers: Record<string, string>;
  nextCreditOn: string | null;
}) {
  // Controlled so a tile can be cleared, which native radios can't do.
  const [picked, setPicked] = useState(() =>
    Object.fromEntries(
      questions.flatMap((question) => {
        const choice = answers[question.id];
        return choice && question.choices.some((option) => option.id === choice) ? [[question.id, choice]] : [];
      }),
    ) as Record<string, string>,
  );
  const [state, action, pending] = useActionState(createRoadmap, null);
  const answered = questions.filter((question) => picked[question.id]).length;

  const pick = (questionId: string, choiceId: string | null) =>
    setPicked((current) => {
      const next = { ...current };
      if (choiceId) next[questionId] = choiceId;
      else delete next[questionId];
      return next;
    });

  return (
    <form action={action} className="flex flex-col gap-9">
      {nextCreditOn && questions.length ? (
        // Answers are saved by "Create my roadmap", which can't run yet; say so before they spend time on them.
        <p className="rounded-well bg-paper-tint px-4 py-3 text-ui leading-snug text-ink ring-1 ring-line-strong ring-inset">
          You can look at these questions now, but answers are only saved when you create your roadmap. Come back to answer
          them once your next credit arrives on <span className="font-semibold tabular-nums">{nextCreditOn}</span>.
        </p>
      ) : null}
      {questions.length ? (
        // Locked while the roadmap is being created, like the quiz.
        <fieldset disabled={pending} className="flex min-w-0 flex-col gap-9">
          <legend className="sr-only">Quick check</legend>
          {questions.map((question, index) => (
            <fieldset key={question.id} className="flex flex-col gap-2">
              <legend className="mb-3 text-strong leading-snug font-semibold text-ink">
                <span className="text-ink-3 tabular-nums">{index + 1}. </span>
                {question.prompt}
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {question.choices.map((choice) => (
                  <label
                    key={choice.id}
                    className="group relative flex min-h-14 cursor-pointer items-center justify-between gap-2 rounded-tile bg-ground px-4 py-3 shadow-clay-press transition-[box-shadow,background-color] hover:not-has-[:checked]:bg-raised/70 hover:not-has-[:checked]:shadow-[var(--clay-1)] has-[:checked]:bg-raised has-[:checked]:shadow-clay-1 has-[:checked]:outline-2 has-[:checked]:-outline-offset-2 has-[:checked]:outline-pine has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-pine forced-colors:border forced-colors:border-[CanvasText]"
                  >
                    <input
                      type="radio"
                      name={`answer:${question.id}`}
                      value={choice.id}
                      checked={picked[question.id] === choice.id}
                      onChange={() => pick(question.id, choice.id)}
                      className="sr-only"
                    />
                    <span className="text-body leading-snug font-semibold text-ink">{choice.label}</span>
                    <span className="hidden size-6 shrink-0 place-items-center rounded-full bg-pine text-paper group-has-[:checked]:grid">
                      <Icon icon={Tick02Icon} size={14} aria-hidden="true" />
                    </span>
                  </label>
                ))}
              </div>
              {picked[question.id] ? (
                <button
                  type="button"
                  onClick={(event) => {
                    // The button disappears once cleared, so keep focus in the question.
                    event.currentTarget.closest("fieldset")?.querySelector("input")?.focus();
                    pick(question.id, null);
                  }}
                  className={`${FLAT_ACTION} self-start`}
                >
                  Clear answer
                  <span className="sr-only"> to question {index + 1}</span>
                </button>
              ) : null}
            </fieldset>
          ))}
        </fieldset>
      ) : null}

      <div className="flex flex-col gap-3">
        {state ? <FormNotice tone="error">{state.message}</FormNotice> : null}
        {nextCreditOn ? (
          <>
            <button type="submit" className="btn btn-pine w-full" disabled aria-describedby="credit-note">
              Create my roadmap
            </button>
            <p id="credit-note" className="rounded-well bg-paper-tint px-4 py-3 text-ui leading-snug text-ink ring-1 ring-line-strong ring-inset">
              You’ve used your roadmap credit for now. You’ll get another on{" "}
              <span className="font-semibold tabular-nums">{nextCreditOn}</span>, and your goal stays saved until then.
            </p>
          </>
        ) : (
          <>
            <SubmitButton pending={pending} pendingLabel="Starting your roadmap…">
              Create my roadmap
            </SubmitButton>
            <p className="text-center text-meta text-ink-3 tabular-nums">
              {questions.length ? `${answered} of ${questions.length} answered. ` : null}
              Creating your roadmap uses 1 roadmap credit.
            </p>
          </>
        )}
      </div>
    </form>
  );
}
