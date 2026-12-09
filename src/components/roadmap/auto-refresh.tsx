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
 * takes under a minute; after about three minutes of the tab being visible it
 * stops asking and offers a Refresh button instead of polling forever. Hidden
 * time doesn't count, ticks are skipped while hidden, and coming back to the
 * tab refreshes straight away.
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
    let visibleMs = 0;
    let lastTick = Date.now();
    let done = false;
    const isVisible = () => document.visibilityState === "visible";

    const tick = () => {
      const now = Date.now();
      if (isVisible()) visibleMs += now - lastTick;
      lastTick = now;
      if (!isVisible()) return;
      router.refresh();
      if (visibleMs >= giveUpMs) {
        done = true;
        window.clearInterval(timer);
        document.removeEventListener("visibilitychange", onVisibility);
        setStopped(true);
      }
    };

    const onVisibility = () => {
      if (done) return;
      // Restart the visible-time clock so hidden time is never counted.
      lastTick = Date.now();
      if (isVisible()) router.refresh();
    };

    const timer = window.setInterval(tick, INTERVAL_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [giveUpMs, router, round]);

  const showStalled = stopped && Boolean(stalledMessage);

  return (
    // `contents` while idle so the empty region adds no gap to the parent layout.
    <div className={showStalled ? "flex flex-wrap items-center gap-x-4 gap-y-3" : "contents"}>
      {/* Always mounted and empty until it stalls, so the message is announced. */}
      <p role="status" className={showStalled ? "text-ui text-ink-2" : "sr-only"}>
        {showStalled ? stalledMessage : ""}
      </p>
      {showStalled ? (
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
      ) : null}
    </div>
  );
}
