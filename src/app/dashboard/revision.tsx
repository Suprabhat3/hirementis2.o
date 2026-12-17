"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { nextReview, queueFor, type Memory, type ReviewCard } from "./coaching";

const subscribe = () => () => {};
const key = (id: string) => "hirementis:review:" + id;

function load(cards: ReviewCard[]) {
  const memory = new Map<string, Memory>();
  for (const card of cards) {
    try {
      const value = JSON.parse(localStorage.getItem(key(card.id)) ?? "null");
      if (
        typeof value?.due === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(value.due) &&
        Number.isInteger(value.streak) &&
        value.streak >= 0 &&
        value.streak <= 3
      )
        memory.set(card.id, value);
    } catch {
      /* Storage can be unavailable in private browsing. */
    }
  }
  return memory;
}

export function Revision({ cards, today }: { cards: ReviewCard[]; today: string }) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!mounted || !cards.length) return null;
  return <Practice key={today + cards.map((c) => c.id).join()} cards={cards} today={today} />;
}

function Practice({ cards, today }: { cards: ReviewCard[]; today: string }) {
  const [memory, setMemory] = useState(() => load(cards));
  const [active, setActive] = useState(false);
  const [shown, setShown] = useState(false);
  const [saved, setSaved] = useState(true);
  const [results, setResults] = useState<{ prompt: string; recalled: boolean; due: string }[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const queue = queueFor(cards, memory, today);
  const card = queue[0];
  const missed = results.filter((r) => !r.recalled);
  const date = (day: string) =>
    new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const next = cards.map((c) => memory.get(c.id)?.due ?? c.due).sort()[0];
  function rate(recalled: boolean) {
    const value = nextReview(today, memory.get(card.id)?.streak ?? 0, recalled);
    try {
      localStorage.setItem(key(card.id), JSON.stringify(value));
    } catch {
      setSaved(false);
    }
    setMemory(new Map(memory).set(card.id, value));
    setResults([...results, { prompt: card.prompt, recalled, due: value.due }]);
    setShown(false);
    heading.current?.focus();
  }
  return (
    <section className="min-w-0 rounded-card bg-raised p-5 shadow-clay-2 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 ref={heading} tabIndex={-1} className="text-heading font-bold" aria-live="polite">
          {card
            ? active
              ? `Review ${results.length + 1} of ${results.length + queue.length}`
              : "Quick revision"
            : results.length
              ? "Revision complete"
              : "Revision scheduled"}
        </h2>
        {card && active && (
          <button className="quiet-link min-h-11 cursor-pointer" onClick={() => setActive(false)}>
            Pause
          </button>
        )}
      </div>
      {card ? (
        active ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-paper bg-paper p-5 shadow-paper wrap-anywhere">
              <p className="text-ui font-semibold text-pine-ink">{card.kind} · Try answering aloud</p>
              <h3 className="mt-2 text-lede font-semibold whitespace-pre-wrap">{card.prompt}</h3>
              {shown && (
                <div className="mt-4 space-y-2 border-t border-line pt-4" role="status">
                  <p className="font-semibold text-pine-ink whitespace-pre-wrap">{card.answer}</p>
                  {card.explanation && <p className="leading-relaxed text-ink-2">{card.explanation}</p>}
                </div>
              )}
            </div>
            {shown ? (
              <div className="flex flex-wrap gap-3">
                <button className="btn btn-clay" onClick={() => rate(false)}>
                  Review tomorrow
                </button>
                <button className="btn btn-pine" onClick={() => rate(true)}>
                  Got it · {date(nextReview(today, memory.get(card.id)?.streak ?? 0, true).due)}
                </button>
              </div>
            ) : (
              <button className="btn btn-pine" onClick={() => setShown(true)}>
                Reveal answer
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="my-3 text-ink-2">
              {queue.length} due today from missed quiz questions and flashcards you marked “Again”.
            </p>
            <button
              className="btn btn-clay"
              onClick={() => {
                setActive(true);
                heading.current?.focus();
              }}
            >
              {results.length ? "Resume revision" : "Start revision"}
            </button>
          </>
        )
      ) : (
        <>
          {results.length > 0 && (
            <p className="mt-2">
              {results.length - missed.length} of {results.length} recalled.
            </p>
          )}
          {missed.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer font-semibold">Revisit tomorrow · {missed.length}</summary>
              <ul className="mt-2 list-disc space-y-2 pl-5 wrap-anywhere">
                {missed.map((m, i) => (
                  <li key={i}>{m.prompt}</li>
                ))}
              </ul>
            </details>
          )}
          <p className="mt-2 text-ink-2">Your next review is due {date(next)}.</p>
        </>
      )}
      <p className="mt-3 text-meta text-ink-2">
        {saved
          ? "Review dates are saved in this browser. Practice doesn’t change your grade."
          : "Browser storage unavailable. Review dates will reset when you leave."}
      </p>
    </section>
  );
}
