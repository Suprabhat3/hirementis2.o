"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowLeft02Icon, ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/ui/icon";

type Props = {
  title: string;
  intro: ReactNode;
  sections: { heading: string; body: ReactNode }[];
  points: string[];
  sources: ReactNode;
  children: ReactNode;
};

export function LessonReader({ title, intro, sections, points, sources, children }: Props) {
  const [page, setPage] = useState(0);
  const [full, setFull] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [answer, setAnswer] = useState("");
  const reader = useRef<HTMLElement>(null);
  const headings = sections.map((section) => section.heading);
  if (points.length) headings.push("Interview practice");
  const last = page >= headings.length - 1;

  function go(index: number) {
    setPage(index);
    setFull(false);
    reader.current?.focus({ preventScroll: true });
    reader.current?.scrollIntoView({ block: "start" });
  }

  return (
    <article
      ref={reader}
      tabIndex={-1}
      aria-label="Lesson reader"
      className="min-w-0 scroll-mt-6 rounded-card bg-paper shadow-paper focus:outline-none forced-colors:border"
    >
      {headings.length > 1 && (
        <div className="rounded-t-card bg-pine px-5 pt-4 pb-5 text-white sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            {full ? (
              <span className="font-semibold">Full lesson</span>
            ) : (
              <label className="relative flex min-h-11 items-center rounded font-semibold focus-within:outline">
                <span aria-live="polite">
                  Part {page + 1} of {headings.length} ⌄
                </span>
                <select
                  aria-label="Lesson outline"
                  value={page}
                  onChange={(e) => go(Number(e.target.value))}
                  className="absolute inset-0 w-full cursor-pointer bg-paper text-ink opacity-0"
                >
                  {headings.map((heading, i) => (
                    <option key={i} value={i}>
                      Part {i + 1} of {headings.length} · {heading}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              onClick={() => (full ? go(page) : setFull(true))}
              className="min-h-11 cursor-pointer text-ui font-semibold underline underline-offset-4 hover:text-on-pine-muted"
            >
              {full ? "Read step by step" : "Read all at once"}
            </button>
          </div>
          {!full && (
            <nav className="flex gap-1" aria-label="Jump to a lesson section">
              {headings.map((heading, i) => (
                <button
                  key={i}
                  type="button"
                  aria-current={page === i ? "step" : undefined}
                  title={heading}
                  aria-label={`Part ${i + 1}. ${heading}`}
                  onClick={() => go(i)}
                  className="group flex min-h-7 flex-1 cursor-pointer items-center rounded-sm"
                >
                  <span
                    className={`h-2 w-full rounded-full group-hover:bg-white ${page === i ? "bg-white" : i < page ? "bg-mint" : "bg-pine-deep"}`}
                  />
                </button>
              ))}
            </nav>
          )}
        </div>
      )}
      <div className="space-y-7 p-5 sm:p-8">
        {(full || page === 0) && intro && <div className="border-l-4 border-pine pl-4 text-strong">{intro}</div>}
        {sections.map(
          ({ heading, body }, index) =>
            (full || index === page) && (
              <section key={index} className="min-w-0">
                <h2 className="mb-4 flex items-start gap-3 text-title leading-tight font-bold wrap-anywhere">
                  <span
                    aria-hidden="true"
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-mint-wash text-body font-bold text-pine-ink"
                  >
                    {index + 1}
                  </span>
                  {heading}
                </h2>
                {body}
              </section>
            ),
        )}
        {points.length > 0 && (
          <section hidden={!full && !last} className="space-y-4">
            <h2 className="text-title leading-tight font-bold">Try an interview answer</h2>
            <p className="text-strong wrap-anywhere">
              How would you explain “{title}” to a teammate? Give one example from a real situation.
            </p>
            <p className="text-ui text-ink-2">
              Say it aloud or jot it down. This practice is optional. Your notes stay here until you leave or reload.
            </p>
            <textarea
              aria-label="Practice answer"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="I’d start by…"
              className="field-input min-h-32 w-full resize-y py-3"
            />
            <button
              type="button"
              aria-expanded={revealed}
              onClick={() => setRevealed(!revealed)}
              className="quiet-link min-h-11 cursor-pointer"
            >
              {revealed ? "Hide key points" : "Compare with key points"}
            </button>
            <div hidden={!revealed} className="rounded-well bg-paper-tint p-4">
              <h3 className="font-bold">Which points did you cover?</h3>
              <ul className="mt-2 divide-y divide-line">
                {points.map((point, i) => (
                  <li key={i}>
                    <label className="flex cursor-pointer items-start gap-3 py-3 leading-relaxed wrap-anywhere has-checked:text-pine-ink">
                      <input type="checkbox" className="mt-1 size-5 shrink-0 accent-pine" />
                      {point}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
        {sources}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
          {!full && page > 0 && (
            <button
              type="button"
              className="quiet-link flex min-h-11 cursor-pointer items-center gap-2"
              onClick={() => go(page - 1)}
            >
              <Icon icon={ArrowLeft02Icon} size={18} /> Previous
            </button>
          )}
          {!full && !last ? (
            <div className="ml-auto flex min-w-0 flex-col items-end gap-2">
              <button type="button" className="btn btn-pine" onClick={() => go(page + 1)}>
                {page + 1 === sections.length ? "Try a recap" : "Continue"} <Icon icon={ArrowRight02Icon} />
              </button>
              <p className="max-w-[42ch] text-right text-meta wrap-anywhere text-ink-2">Next · {headings[page + 1]}</p>
            </div>
          ) : (
            children
          )}
        </div>
      </div>
    </article>
  );
}
