"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshIcon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";

const INTERVAL_MS = 4_000;
const GIVE_UP_MS = 3 * 60_000;

/**
 * Re-renders the page from the server every few seconds while a roadmap is
 * being planned, so it appears without a manual reload. Planning normally
 * takes under a minute; after about three minutes it stops asking and offers
 * a Refresh button instead of polling forever. Skips ticks while the tab is
 * hidden.
 */
export function AutoRefresh({
  giveUpMs = GIVE_UP_MS,
  stalledMessage = "This is taking longer than usual. Refresh to check again. If planning has stalled, we stop it within two hours and give your credit back.",
}: { giveUpMs?: number; stalledMessage?: string | null } = {}) {
  const router = useRouter();
  // Bumped by the Refresh button to start a fresh round of polling.
  const [round, setRound] = useState(0);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - started >= giveUpMs) {
        window.clearInterval(timer);
        if (document.visibilityState === "visible") router.refresh();
        setStopped(true);
        return;
      }
      if (document.visibilityState === "visible") router.refresh();
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [giveUpMs, router, round]);

  if (!stopped || !stalledMessage) return null;

  return (
    <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <p className="text-[15px] text-ink-2">{stalledMessage}</p>
      <button
        type="button"
        className="btn btn-clay"
        onClick={() => {
          setStopped(false);
          setRound((current) => current + 1);
          router.refresh();
        }}
      >
        <Icon icon={RefreshIcon} size={18} aria-hidden="true" />
        Refresh
      </button>
    </div>
  );
}
