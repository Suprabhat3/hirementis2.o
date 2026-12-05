"use client";

import { useState } from "react";

const statusMessage = {
  PREPARING: "Getting this item ready.",
  READY: "Your tasks are ready.",
  RATE_LIMITED: "You’ve reached today’s preparation limit.",
  FAILED: "We couldn’t get this item ready.",
  COMPLETED: "Item complete.",
  SKIPPED: "Item skipped.",
} as const;

export function ItemAnnouncer({ state, followUpCount }: { state: keyof typeof statusMessage | null; followUpCount: number }) {
  const [previous, setPrevious] = useState({ state, followUpCount });
  const [message, setMessage] = useState("");

  if (previous.state !== state || previous.followUpCount !== followUpCount) {
    setPrevious({ state, followUpCount });
    if (previous.state !== state && state) setMessage(statusMessage[state]);
    if (followUpCount > previous.followUpCount) setMessage("New follow-up tasks have been added for you.");
  }

  return <p role="status" className="sr-only">{message}</p>;
}
