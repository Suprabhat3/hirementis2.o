"use client";

import { useState } from "react";

export type RoadmapPhase = "planning" | "rebuilding" | "ready" | "failed" | "rebuild-failed";

/** What changed, in words, for the moves a waiting user cares about. */
function announcement(from: RoadmapPhase, to: RoadmapPhase) {
  if (from === "planning" && to === "ready") return "Your roadmap is ready.";
  if (from === "planning" && to === "failed") return "We couldn’t plan your roadmap. Your roadmap credit was given back.";
  if (from === "rebuilding" && to === "ready") return "Your rebuilt roadmap is ready.";
  if (from === "rebuilding" && to === "rebuild-failed") {
    return "Your rebuild didn’t work. Your roadmap credit was given back, and this roadmap is unchanged.";
  }
  return null;
}

/**
 * A polite live region for /roadmap. The page swaps from "planning" to the
 * roadmap (or the failure) through router.refresh(), which screen readers
 * don't notice. This stays mounted across those swaps, so it can say what
 * changed. It starts empty: a page that loads already finished announces
 * nothing.
 */
export function RoadmapStatusAnnouncer({ phase }: { phase: RoadmapPhase }) {
  const [shown, setShown] = useState(phase);
  const [message, setMessage] = useState("");

  // Compared during render (React's pattern for reacting to a changed prop).
  if (phase !== shown) {
    setShown(phase);
    const next = announcement(shown, phase);
    if (next) setMessage(next);
  }

  return (
    <p role="status" className="sr-only">
      {message}
    </p>
  );
}
