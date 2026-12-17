import Link from "next/link";
import type { ReactNode } from "react";

import { Change, ScoreTag } from "@/components/feedback/score-tag";
import type { InterviewProgress } from "@/modules/feedback/queries";
import { formatScore } from "@/modules/feedback/scoring";
import { interviewTypeLabel } from "@/modules/interviews/config";

/**
 * Side-rail cards for the interview pages (DESIGN.md › Layout, "Work + rail"):
 * from 980px the work sits on the left and these fill the 300–340px rail.
 */

const card = "rounded-card bg-raised p-6 shadow-clay-2 forced-colors:border forced-colors:border-[CanvasText]";

/** Work on the left, rail on the right from 980px; below that the rail follows the work. */
export function InterviewColumns({ children, rail, railLabel }: { children: ReactNode; rail: ReactNode; railLabel: string }) {
  return (
    <div className="mt-6 grid items-start gap-10 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,340px)] min-[980px]:gap-12">
      <div className="flex min-w-0 flex-col gap-8">{children}</div>
      <aside aria-label={railLabel} className="flex min-w-0 flex-col gap-6 min-[980px]:sticky min-[980px]:top-8">
        {rail}
      </aside>
    </div>
  );
}

const STEPS = [
  { title: "We write your questions", text: "From your topic or job, pitched at your level. About a minute; you can leave the page." },
  { title: "Check your setup", text: "Test your microphone in the lobby. The camera is optional and stays on your device." },
  { title: "Talk it through", text: "A voice call with your interviewer, who asks follow-ups like a real one would." },
  { title: "Read your report", text: "A score for every answer, what to try next time and how your delivery came across." },
] as const;

export type InterviewStep = 1 | 2 | 3 | 4;

/** The four stages of a mock interview; `current` marks where this one is. */
export function HowItWorks({ current }: { current?: InterviewStep }) {
  return (
    <section aria-labelledby="how-it-works" className={card}>
      <h2 id="how-it-works" className="text-lede leading-tight font-bold text-ink">
        {current ? "Where you are" : "How it works"}
      </h2>
      <ol className="mt-4 flex flex-col gap-4">
        {STEPS.map((step, index) => {
          const number = (index + 1) as InterviewStep;
          const state = !current ? "idle" : number < current ? "done" : number === current ? "current" : "later";
          return (
            <li key={step.title} aria-current={state === "current" ? "step" : undefined} className="flex gap-3.5">
              <span
                aria-hidden="true"
                className={`grid size-8 shrink-0 place-items-center rounded-full font-display text-sm font-bold tabular-nums ${
                  state === "current" ? "bg-raised text-pine-ink shadow-clay-2 outline-2 outline-pine"
                    : state === "done" ? "bg-mint-wash text-pine-ink"
                      : "bg-sunken text-ink-2 shadow-clay-press"
                }`}
              >
                {number}
              </span>
              <div className="min-w-0 pt-1">
                <p className={`text-ui leading-snug font-bold ${state === "later" ? "text-ink-2" : "text-ink"}`}>
                  {step.title}
                  {state === "done" ? <span className="sr-only"> (done)</span> : null}
                  {state === "current" ? <span className="sr-only"> (you are here)</span> : null}
                </p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink-2">{step.text}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const TIPS = [
  "Find a quiet room. Headphones keep the interviewer’s voice out of your microphone.",
  "Think out loud. How you reach an answer is scored, not only the answer.",
  "It’s fine to ask the interviewer to repeat or rephrase a question.",
  "Short pauses are normal. Take a breath before a long answer.",
] as const;

export function InterviewTips() {
  return (
    <section aria-labelledby="interview-tips" className={card}>
      <h2 id="interview-tips" className="text-lede leading-tight font-bold text-ink">Before you start</h2>
      <ul className="mt-3 flex flex-col">
        {TIPS.map((tip) => (
          <li key={tip} className="border-t border-line py-2.5 text-sm leading-relaxed text-ink-2 first:border-t-0">{tip}</li>
        ))}
      </ul>
    </section>
  );
}

/** The page's one pine action, with the credit line under it. */
export function StartInterviewCard({ openHref, canStart, creditLine }: { openHref: string | null; canStart: boolean; creditLine: string }) {
  return (
    <section aria-labelledby="start-interview" className={card}>
      <h2 id="start-interview" className="text-lede leading-tight font-bold text-ink">
        {openHref ? "You have an interview open" : "Practise an interview"}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-2">
        {openHref ? "Finish or cancel it before starting another." : creditLine}
      </p>
      {openHref ? <Link className="btn btn-pine mt-4 w-full" href={openHref}>Open current interview</Link>
        : canStart ? <Link className="btn btn-pine mt-4 w-full" href="/interviews/new">New interview</Link>
          : null}
    </section>
  );
}

const SHOWN_SCORES = 8;

/**
 * Reports written, the average and the latest change, with one bar per recent
 * report (one series, so one hue and no legend). The bars are decorative for
 * screen readers; the list after them carries the same numbers.
 */
export function ProgressSummary({ progress, timeZone }: { progress: InterviewProgress; timeZone: string }) {
  if (!progress.length) return null;
  const recent = progress.slice(-SHOWN_SCORES);
  const latest = progress[progress.length - 1];
  const previous = progress.length > 1 ? progress[progress.length - 2] : null;
  const average = progress.reduce((sum, entry) => sum + entry.score, 0) / progress.length;
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone });
  const label = (entry: InterviewProgress[number]) => entry.focus ?? `${interviewTypeLabel(entry.type)} interview`;

  return (
    <section aria-labelledby="interview-progress" className={card}>
      <h2 id="interview-progress" className="text-lede leading-tight font-bold text-ink">Your progress</h2>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-well bg-sunken px-3.5 py-3 shadow-clay-press">
          <dt className="text-sm text-ink-2">Reports</dt>
          <dd className="font-display text-figure leading-tight font-bold text-ink tabular-nums">{progress.length}</dd>
        </div>
        <div className="rounded-well bg-sunken px-3.5 py-3 shadow-clay-press">
          <dt className="text-sm text-ink-2">Average</dt>
          <dd className="font-display text-figure leading-tight font-bold text-ink tabular-nums">
            {formatScore(average)}<span className="sr-only"> out of 10</span>
          </dd>
        </div>
      </dl>
      {recent.length > 1 ? (
        <figure className="mt-5">
          <div aria-hidden="true" className="flex h-20 items-end gap-0.5 border-b border-line">
            {recent.map((entry) => (
              <span
                key={entry.id}
                title={`${label(entry)} · ${date.format(entry.createdAt)} · ${formatScore(entry.score)}`}
                className={`max-w-6 min-w-1.5 flex-1 rounded-t-[4px] ${entry.id === latest.id ? "bg-pine" : "bg-pine/45"}`}
                style={{ height: `${Math.max(4, (entry.score / 10) * 100)}%` }}
              />
            ))}
          </div>
          <figcaption className="mt-2 flex items-baseline justify-between gap-3 text-sm text-ink-2">
            <span>Last {recent.length} reports</span>
            {previous ? <span>Latest <Change value={latest.score - previous.score} /></span> : null}
          </figcaption>
          <ol className="sr-only">
            {recent.map((entry) => (
              <li key={entry.id}>{label(entry)}, {date.format(entry.createdAt)}: {formatScore(entry.score)} out of 10</li>
            ))}
          </ol>
        </figure>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <span className="min-w-0 text-sm wrap-anywhere text-ink-2">Latest: {label(latest)}</span>
        <ScoreTag score={latest.score} />
      </div>
    </section>
  );
}

/** Flat label–value rows about one interview, for the detail page's rail. */
export function InterviewFacts({ facts }: { facts: { term: string; value: string }[] }) {
  return (
    <section aria-labelledby="interview-facts" className={card}>
      <h2 id="interview-facts" className="text-lede leading-tight font-bold text-ink">About this interview</h2>
      <dl className="mt-3 flex flex-col">
        {facts.map((fact) => (
          <div key={fact.term} className="flex items-baseline justify-between gap-4 border-t border-line py-2.5 first:border-t-0">
            <dt className="text-ui text-ink-2">{fact.term}</dt>
            <dd className="min-w-0 text-right text-ui font-semibold wrap-anywhere text-ink">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
