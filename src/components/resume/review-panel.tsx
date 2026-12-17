"use client";

import { ArrowDown01Icon, CheckmarkCircle02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { useEffect, useId, useRef, useState } from "react";

import { Icon } from "@/components/ui/icon";
import type { AiReview, ReviewChange, TailorKeyword } from "@/modules/resumes/types";

import { CheckThis, FLAT_BUTTON, MarkedText, PanelShell, QUIET_BUTTON, Spinner, TEXTAREA } from "./panel-parts";

type Decision = "keep" | "skip";

/**
 * Review, then apply (docs/RESUME_BUILDER_PLAN.md § 4.3). Every AI change is
 * a card with Keep, Skip and (for text) Edit. Nothing goes into the resume
 * until "Apply" is pressed, and then only the kept cards, with the user's
 * edits. Cards left undecided count as skipped, and the footer says so.
 */
export function ReviewPanel({
  review,
  busy,
  onKeep,
  onRerun,
  onClose,
}: {
  review: AiReview;
  busy: boolean;
  onKeep: (kept: ReviewChange[]) => void;
  onRerun: (answers: { question: string; answer: string }[]) => void;
  onClose: () => void;
}) {
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});
  const statusRef = useRef<HTMLParagraphElement>(null);

  // A new review (a rerun with answers) starts with fresh decisions.
  const [seen, setSeen] = useState(review);
  if (review !== seen) {
    setSeen(review);
    setDecisions({});
    setEdits({});
  }

  const decide = (id: string, decision: Decision | null) =>
    setDecisions((current) => {
      const next = { ...current };
      if (decision) next[id] = decision;
      else delete next[id];
      return next;
    });

  const kept = review.changes.filter((change) => decisions[change.id] === "keep");
  const skipped = review.changes.filter((change) => decisions[change.id] === "skip").length;
  const undecided = review.changes.length - kept.length - skipped;
  const summary = review.changes.length
    ? `${kept.length} kept · ${skipped} skipped · ${undecided} to review`
    : "No changes suggested";

  // Write the summary into a region mounted empty, so it is announced (DESIGN.md › Live regions).
  useEffect(() => {
    if (statusRef.current) statusRef.current.textContent = summary;
  }, [summary]);

  function finish() {
    onKeep(kept.map((change) => (change.editable && edits[change.id] !== undefined ? { ...change, after: edits[change.id] } : change)));
  }

  const setAll = (decision: Decision) =>
    setDecisions(Object.fromEntries(review.changes.map((change) => [change.id, decision])));

  return (
    <PanelShell
      title={review.title}
      intro="Keep or skip each change. Nothing goes into your resume until you apply it."
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          <p ref={statusRef} aria-live="polite" className="text-meta font-semibold text-ink-2 tabular-nums" />
          {review.changes.length ? (
            <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
              <button type="button" className={`${FLAT_BUTTON} -ml-3`} disabled={busy} onClick={() => setAll("keep")}>
                Keep all
              </button>
              <button type="button" className={QUIET_BUTTON} disabled={busy} onClick={() => setAll("skip")}>
                Skip all
              </button>
              <button type="button" className="btn btn-clay ml-auto" disabled={busy} onClick={finish}>
                {kept.length ? `Apply ${kept.length} ${kept.length === 1 ? "change" : "changes"}` : "Done, keep nothing"}
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-clay self-end" onClick={onClose}>
              Done
            </button>
          )}
          {kept.length && undecided ? (
            <p className="text-meta text-ink-3">The {undecided} you haven’t decided on will be skipped.</p>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {busy ? (
          <p className="flex items-center gap-2 rounded-well bg-paper-tint px-4 py-3 text-ui text-ink-2" role="status">
            <Spinner />
            Rewriting with your answers…
          </p>
        ) : null}

        {review.questions.length ? (
          <Questions key={review.questions.join("|")} questions={review.questions} canRerun={Boolean(review.rerun)} busy={busy} onRerun={onRerun} />
        ) : null}

        {review.keywords?.length ? <KeywordStrip keywords={review.keywords} /> : null}

        {review.note ? (
          <div className="rounded-well bg-mint-wash px-4 py-3 text-ui leading-relaxed text-pine-ink">
            <p className="font-bold">A note from the AI</p>
            <p className="mt-1">{review.note}</p>
          </div>
        ) : null}

        {review.changes.length ? (
          <ol className="flex flex-col gap-4" aria-label="Suggested changes">
            {review.changes.map((change, index) => (
              <ChangeCard
                key={change.id}
                change={change}
                index={index}
                total={review.changes.length}
                decision={decisions[change.id] ?? null}
                edited={edits[change.id]}
                disabled={busy}
                onDecide={(decision) => decide(change.id, decision)}
                onEdit={(text) => setEdits((current) => ({ ...current, [change.id]: text }))}
              />
            ))}
          </ol>
        ) : (
          <p className="text-body leading-relaxed text-ink-2">
            The AI didn’t suggest any changes{review.questions.length ? " yet. Answer its questions above to get a rewrite." : ". This part may already be in good shape."}
          </p>
        )}
      </div>
    </PanelShell>
  );
}

function Questions({
  questions,
  canRerun,
  busy,
  onRerun,
}: {
  questions: string[];
  canRerun: boolean;
  busy: boolean;
  onRerun: (answers: { question: string; answer: string }[]) => void;
}) {
  const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ""));
  const baseId = useId();
  const answered = questions
    .map((question, index) => ({ question, answer: answers[index]?.trim() ?? "" }))
    .filter((entry) => entry.answer);

  return (
    <section aria-labelledby={`${baseId}-title`} className="rounded-well bg-paper-tint p-4 ring-1 ring-line">
      <h3 id={`${baseId}-title`} className="text-strong font-bold text-ink">
        The AI needs a few facts
      </h3>
      <p className="mt-1 text-meta leading-snug text-ink-2">
        {canRerun
          ? "Answer what you can, then rewrite. It never guesses numbers or results for you."
          : "Fill these in on your resume yourself. The AI never guesses numbers or results for you."}
      </p>
      <ol className="mt-3 flex flex-col gap-3">
        {questions.map((question, index) => (
          <li key={index} className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-${index}`} className="field-label text-ink">
              {question}
            </label>
            {canRerun ? (
              <textarea
                id={`${baseId}-${index}`}
                rows={1}
                maxLength={500}
                value={answers[index]}
                disabled={busy}
                placeholder="Your answer, or leave blank"
                className={`${TEXTAREA} min-h-14`}
                onChange={(event) =>
                  setAnswers((current) => current.map((value, position) => (position === index ? event.target.value : value)))
                }
              />
            ) : null}
          </li>
        ))}
      </ol>
      {canRerun ? (
        <button
          type="button"
          className={`${FLAT_BUTTON} -ml-3 mt-2`}
          disabled={busy || !answered.length}
          onClick={() => onRerun(answered)}
        >
          {busy ? <Spinner /> : null}
          Answer and rewrite
          <span className="font-medium text-ink-3">· uses 1 AI edit</span>
        </button>
      ) : null}
    </section>
  );
}

const KEYWORD_GROUPS: { status: TailorKeyword["status"]; title: string; tone: string }[] = [
  { status: "on-resume", title: "Already on your resume", tone: "bg-mint-wash text-pine-ink" },
  { status: "added", title: "Brought forward by these changes", tone: "bg-paper text-pine-ink ring-2 ring-pine ring-inset" },
  { status: "missing", title: "Not on your resume", tone: "bg-copper-wash text-copper-ink" },
];

/** The job's skills, grouped by where they stand (§ 8). A word heads each group, so colour is never the only sign. */
function KeywordStrip({ keywords }: { keywords: TailorKeyword[] }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h3 id={headingId} className="text-strong font-bold text-ink">
        Skills the job asks for
      </h3>
      {KEYWORD_GROUPS.map((group) => {
        const items = keywords.filter((keyword) => keyword.status === group.status);
        if (!items.length) return null;
        return (
          <div key={group.status}>
            <p className="text-meta font-semibold text-ink-2">
              {group.title} <span className="tabular-nums text-ink-3">({items.length})</span>
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {items.map((keyword) => (
                <li key={keyword.skill} className={`rounded-[10px] px-2.5 py-1 text-meta font-semibold ${group.tone}`}>
                  {keyword.skill}
                  {keyword.importance !== "PREFERRED" ? <span className="font-medium opacity-80"> · must-have</span> : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {keywords.some((keyword) => keyword.status === "missing") ? (
        <p className="text-meta leading-snug text-ink-2">
          Skills you haven’t shown yet stay off your resume. Practise them on your roadmap first, then add them.
        </p>
      ) : null}
    </section>
  );
}

function ChangeCard({
  change,
  index,
  total,
  decision,
  edited,
  disabled,
  onDecide,
  onEdit,
}: {
  change: ReviewChange;
  index: number;
  total: number;
  decision: Decision | null;
  edited: string | undefined;
  disabled: boolean;
  onDecide: (decision: Decision | null) => void;
  onEdit: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(edited ?? change.after ?? "");
  const editId = useId();
  const after = edited ?? change.after;
  const kind = change.before === null ? "Add" : change.after === null ? "Remove" : "Change";

  const frame =
    decision === "keep"
      ? "bg-mint-wash/50 ring-2 ring-pine"
      : decision === "skip"
        ? "bg-paper-tint ring-1 ring-line"
        : "bg-paper ring-1 ring-line-strong/60";

  return (
    <li className={`rounded-well p-4 transition-[background-color,box-shadow] duration-150 ${frame}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="min-w-0 text-meta font-semibold text-ink-2 wrap-anywhere">
          <span className="sr-only">
            Change {index + 1} of {total}.{" "}
          </span>
          {kind} · {change.where}
        </p>
        {decision ? (
          <p className={`inline-flex items-center gap-1 text-meta font-bold ${decision === "keep" ? "text-pine-ink" : "text-ink-3"}`}>
            {decision === "keep" ? <Icon icon={CheckmarkCircle02Icon} size={16} aria-hidden="true" /> : null}
            {decision === "keep" ? (edited !== undefined ? "Kept, edited" : "Kept") : "Skipped"}
          </p>
        ) : null}
      </div>

      <div className={`mt-2 flex flex-col gap-1.5 ${decision === "skip" ? "opacity-70" : ""}`}>
        {change.before !== null ? (
          <p className="text-ui leading-relaxed whitespace-pre-line text-ink-3 line-through decoration-ink-3/70">
            <span className="sr-only">Before: </span>
            {change.before}
          </p>
        ) : null}
        {change.before !== null && after !== null ? (
          <Icon icon={ArrowDown01Icon} size={16} className="text-ink-3" aria-hidden="true" />
        ) : null}
        {after !== null ? (
          editing ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={editId} className="field-label">
                Edit before keeping
              </label>
              <textarea
                id={editId}
                autoFocus
                value={draft}
                maxLength={600}
                className={TEXTAREA}
                onChange={(event) => setDraft(event.target.value)}
              />
            </div>
          ) : (
            <p className="text-body leading-relaxed whitespace-pre-line text-ink">
              <span className="sr-only">{change.before !== null ? "After: " : "New: "}</span>
              <MarkedText text={after} checkNumbers={change.checkNumbers} />
            </p>
          )
        ) : (
          <p className="text-meta font-semibold text-ink-2">This will be removed.</p>
        )}
      </div>

      {change.reason ? <p className="mt-2 text-meta leading-snug text-ink-2">Why: {change.reason}</p> : null}
      {change.checkNumbers.length ? (
        <div className="mt-2">
          <CheckThis numbers={change.checkNumbers} />
        </div>
      ) : null}
      {change.placeholders.length ? (
        <p className="mt-2 text-meta leading-snug text-ink-2">
          Has {change.placeholders.length === 1 ? "a blank" : `${change.placeholders.length} blanks`} for you to fill in. You can keep it and fill {change.placeholders.length === 1 ? "it" : "them"} in on the form.
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-1">
        {editing ? (
          <>
            <button
              type="button"
              className={`${FLAT_BUTTON} -ml-3`}
              disabled={disabled || !draft.trim()}
              onClick={() => {
                onEdit(draft.trim());
                onDecide("keep");
                setEditing(false);
              }}
            >
              Keep my edit
            </button>
            <button type="button" className={QUIET_BUTTON} onClick={() => setEditing(false)}>
              Cancel edit
            </button>
          </>
        ) : decision ? (
          <button type="button" className={`${QUIET_BUTTON} -ml-3`} disabled={disabled} onClick={() => onDecide(null)}>
            Undo {decision === "keep" ? "keep" : "skip"}
          </button>
        ) : (
          <>
            <button type="button" className={`${FLAT_BUTTON} -ml-3`} disabled={disabled} onClick={() => onDecide("keep")}>
              <Icon icon={CheckmarkCircle02Icon} size={18} aria-hidden="true" />
              Keep
            </button>
            <button type="button" className={QUIET_BUTTON} disabled={disabled} onClick={() => onDecide("skip")}>
              Skip
            </button>
            {change.editable && after !== null ? (
              <button
                type="button"
                className={QUIET_BUTTON}
                disabled={disabled}
                onClick={() => {
                  setDraft(after);
                  setEditing(true);
                }}
              >
                <Icon icon={PencilEdit02Icon} size={18} aria-hidden="true" />
                Edit
              </button>
            ) : null}
          </>
        )}
      </div>
    </li>
  );
}
