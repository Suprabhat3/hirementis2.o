"use client";

import type { ReactNode } from "react";
import { ScoreTag } from "@/components/feedback/score-tag";
import { GuidedPanel, useGuide } from "@/components/ui/guided-panel";
import { PlayFrom } from "./playback";

type Answer = {
  question: string;
  score: number;
  startMs: number | null;
  feedback: ReactNode;
  idealAnswer: string;
  missing: string[];
};

export function AnswerReview({ answers }: { answers: Answer[] }) {
  const guide = useGuide();
  if (!answers.length) return null;
  const labels = [...answers.map((_, i) => `Question ${i + 1} of ${answers.length}`), "Your practice plan"];
  const priority = answers.map((answer, i) => ({ ...answer, i })).sort((a, b) => a.score - b.score);
  const recap = guide.page === answers.length;
  return (
    <GuidedPanel
      guide={guide}
      labels={labels}
      status={recap ? "Lowest score first" : "Answer review"}
      next={guide.page === answers.length - 1 ? "See practice plan" : "Next question"}
    >
      {!recap && (
        <select
          aria-label="Jump to an interview question"
          value={guide.page}
          onChange={(event) => guide.go(Number(event.target.value))}
          className="field-input w-full min-w-0 truncate"
        >
          {answers.map((item, i) => (
            <option key={i} value={i}>
              {i + 1}. {item.question}
            </option>
          ))}
          <option value={answers.length}>Your practice plan</option>
        </select>
      )}
      {answers.map((item, i) => (
        <div key={i} hidden={guide.page !== i} className="space-y-4 wrap-anywhere">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h3 className="min-w-0 flex-1 basis-60 text-lede leading-snug font-bold">{item.question}</h3>
            <ScoreTag score={item.score} />
          </div>
          <PlayFrom ms={item.startMs} />
          {item.feedback}
          <div className="space-y-3 rounded-well bg-paper-tint p-4">
            <label className="block font-bold text-pine-ink" htmlFor={`retry-${i}`}>
              Try the answer again
            </label>
            <p className="text-ui text-ink-2">
              Say it aloud or draft it here before comparing. Drafts are ungraded and clear when you leave or reload.
            </p>
            <textarea id={`retry-${i}`} className="field-input min-h-28 w-full resize-y py-3" />
            <details>
              <summary className="cursor-pointer py-3 font-semibold text-pine-ink">
                Compare with a strong answer
              </summary>
              <p className="leading-relaxed whitespace-pre-wrap text-ink-2">{item.idealAnswer}</p>
            </details>
          </div>
        </div>
      ))}
      {recap && (
        <>
          <p>Start with one question. Practise it aloud, then check your answer against the feedback.</p>
          <ol className="divide-y divide-line">
            {priority.map((item) => (
              <li key={item.i}>
                <button
                  type="button"
                  className="flex w-full cursor-pointer flex-wrap items-start justify-between gap-3 rounded-well px-2 py-4 text-left hover:bg-paper-tint"
                  onClick={() => guide.go(item.i)}
                >
                  <span className="min-w-0 flex-1 basis-52 wrap-anywhere">
                    <span className="quiet-link text-ui">Practise question {item.i + 1}</span>
                    <strong className="mt-1 block">{item.question}</strong>
                    {item.missing[0] && <span className="mt-2 block text-ink-2">Include · {item.missing[0]}</span>}
                  </span>
                  <ScoreTag score={item.score} />
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </GuidedPanel>
  );
}
