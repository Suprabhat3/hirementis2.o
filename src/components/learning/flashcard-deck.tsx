"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import type { FlashcardsContent } from "@/lib/ai/schemas/library";
import { finishFlashcards } from "@/modules/learning/actions";

import { ActionMessage } from "./action-form";

type Rating = { index: number; rating: "got-it" | "again" };

/** How many times one card can come back in the review round. */
const MAX_REVIEWS = 3;

/**
 * Walks the rating history: the first pass is every card once, then a review
 * round where a card rated "Again" goes to the back of the queue until it's
 * rated "Got it" or has been reviewed MAX_REVIEWS times. `submitted` is what
 * finishFlashcards expects: the first pass plus each repeated card's first
 * review, once.
 */
function walkDeck(cardCount: number, ratings: Rating[]) {
  const firstPass = ratings.slice(0, cardCount);
  const queue = firstPass.filter((rating) => rating.rating === "again").map((rating) => rating.index);
  const reviewsByCard = new Map<number, number>();
  const firstReviews: Rating[] = [];
  let reviewed = 0;
  for (const rating of ratings.slice(cardCount)) {
    queue.shift();
    reviewed += 1;
    const seen = (reviewsByCard.get(rating.index) ?? 0) + 1;
    reviewsByCard.set(rating.index, seen);
    if (seen === 1) firstReviews.push(rating);
    if (rating.rating === "again" && seen < MAX_REVIEWS) queue.push(rating.index);
  }
  return { queue, reviewed, submitted: [...firstPass, ...firstReviews] };
}

export function FlashcardDeck({
  cards,
  taskId,
  canFinish,
  done = false,
}: {
  cards: FlashcardsContent["cards"];
  taskId: string;
  canFinish: boolean;
  /** Already completed: no finish button, unless this visit just finished it. */
  done?: boolean;
}) {
  const [state, submit, pending] = useActionState(finishFlashcards.bind(null, taskId), {});
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [flipped, setFlipped] = useState(false);
  const flipButton = useRef<HTMLButtonElement>(null);
  const finished = useRef<HTMLHeadingElement>(null);
  const position = ratings.length;
  const deck = walkDeck(cards.length, ratings);
  const reviewing = position >= cards.length;
  const index = reviewing ? deck.queue[0] : position;
  const card = index === undefined ? undefined : cards[index];

  useEffect(() => {
    if (position) (flipButton.current ?? finished.current)?.focus();
  }, [position]);

  const latest = new Map(ratings.map(({ index, rating }) => [index, rating]));
  const revisit = cards.filter((_, i) => latest.get(i) === "again");
  const recalled = latest.size - revisit.length;

  if (!card || index === undefined) {
    return (
      <section className="flex flex-col items-start gap-3 rounded-paper bg-mint-wash p-5 text-pine-ink sm:p-6">
        <h2 ref={finished} tabIndex={-1} className="text-heading font-bold">
          {cards.length ? "Deck reviewed" : "No cards to review"}
        </h2>
        {cards.length > 0 && (
          <>
            <p>
              You marked {recalled} of {cards.length} cards “Got it” on your last try.
            </p>
            {revisit.length > 0 && (
              <div className="w-full rounded-well bg-paper p-4">
                <h3 className="font-bold">Worth another look · {revisit.length}</h3>
                <p className="mt-1 text-ui text-ink-2">Try each prompt aloud, then open it to check your answer.</p>
                {revisit.map((item, i) => (
                  <details key={i} className="mt-2 border-t border-line wrap-anywhere">
                    <summary className="cursor-pointer py-3 font-semibold">{item.front}</summary>
                    <p className="pb-3 leading-relaxed whitespace-pre-wrap text-ink-2">{item.back}</p>
                  </details>
                ))}
              </div>
            )}
          </>
        )}
        {canFinish && (!done || state.success) ? (
          <form action={submit} className="flex flex-col items-start gap-3">
            <input type="hidden" name="ratings" value={JSON.stringify(deck.submitted)} />
            <ActionMessage state={state} />
            {state.success ? null : (
              <button type="submit" className="btn btn-pine" disabled={pending} aria-busy={pending || undefined}>
                {pending ? "Saving…" : "Finish flashcards"}
              </button>
            )}
          </form>
        ) : null}
      </section>
    );
  }

  function rate(index: number, rating: Rating["rating"]) {
    setRatings((current) => [...current, { index, rating }]);
    setFlipped(false);
  }

  return (
    <section aria-label="Flashcard deck" className="flex flex-col gap-3">
      <p className="text-meta font-semibold text-ink-2 tabular-nums">
        {reviewing
          ? `Review ${deck.reviewed + 1} · ${deck.queue.length === 1 ? "1 card" : `${deck.queue.length} cards`} left to review`
          : `Card ${position + 1} of ${cards.length}`}
      </p>
      <div className="flex h-2 gap-1" aria-hidden="true">
        {cards.map((_, i) => (
          <span
            key={i}
            className={`flex-1 rounded-full ${latest.get(i) === "got-it" ? "bg-pine" : latest.has(i) ? "bg-copper" : "bg-sunken"}`}
          />
        ))}
      </div>
      <p className="text-ui text-ink-2">
        {recalled} got it · {revisit.length} to revisit
      </p>
      <div
        id="flashcard-text"
        aria-live="polite"
        aria-atomic="true"
        className="flex min-h-52 flex-col justify-center gap-2 rounded-paper bg-paper p-5 shadow-paper sm:p-8"
      >
        <h2 className="field-label">{flipped ? "Answer" : "Prompt"}</h2>
        <p className="text-lede leading-relaxed font-semibold whitespace-pre-wrap wrap-anywhere text-ink">
          {flipped ? card.back : card.front}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          ref={flipButton}
          type="button"
          aria-controls="flashcard-text"
          className={`btn ${flipped ? "btn-clay" : "btn-pine"}`}
          onClick={() => setFlipped((value) => !value)}
        >
          {flipped ? "Show prompt" : "Show answer"}
        </button>
        {flipped ? (
          <>
            <button type="button" className="btn btn-pine" onClick={() => rate(index, "got-it")}>
              Got it
            </button>
            <button type="button" className="btn btn-clay" onClick={() => rate(index, "again")}>
              Again
            </button>
          </>
        ) : null}
      </div>
    </section>
  );
}
