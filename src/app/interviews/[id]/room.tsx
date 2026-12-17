"use client";

import { useEffect, useRef, useState } from "react";

import { CallToolbar } from "@/components/interview/call-toolbar";
import { CameraPreview } from "@/components/interview/camera-preview";
import { CaptionStrip } from "@/components/interview/caption-strip";
import { InterviewerTile } from "@/components/interview/interviewer-tile";
import type { Caption } from "@/lib/interview-provider/types";
import { formatTime } from "@/modules/interviews/config";

export function InterviewRoom({ durationMin, startedAt, speaking, take, stream, final, partial, onMute, onEnd }: {
  durationMin: number; startedAt: number; speaking: boolean; take: 1 | 2; stream: MediaStream | null;
  final: Caption | null; partial: Caption | null; onMute(value: boolean): void; onEnd(): void;
}) {
  const [seconds, setSeconds] = useState(durationMin * 60);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [paused, setPaused] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const frame = useRef<HTMLElement>(null);

  useEffect(() => {
    // Bring the whole call into view (short landscape screens would otherwise hide End below the fold).
    heading.current?.focus({ preventScroll: true });
    frame.current?.scrollIntoView({ block: "start" });
    const timer = window.setInterval(() => {
      setSeconds(Math.max(0, Math.ceil((startedAt + durationMin * 60_000 - Date.now()) / 1000)));
    }, 250);
    return () => window.clearInterval(timer);
  }, [durationMin, startedAt]);

  // Each message is announced once, when the text changes.
  const timeNotice = seconds === 0 ? "Time’s up. Wrapping up…" : seconds <= 60 ? "One minute left" : "";

  // Short landscape screens (phones on their side) put the controls beside the interviewer, so End never needs a scroll.
  return (
    <section ref={frame} aria-labelledby="live-room"
      className="mt-6 w-full scroll-mt-2 rounded-card bg-stage p-3 shadow-clay-dark sm:p-5 min-[980px]:grid min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,320px)] min-[980px]:items-start min-[980px]:gap-x-5 [@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-[minmax(0,1fr)_minmax(13rem,17rem)] [@media(max-height:500px)]:gap-x-3 [@media(max-height:500px)]:p-3">
      <header className="flex flex-wrap items-center justify-between gap-3 px-2 pt-1 pb-4 text-on-dark min-[980px]:col-span-full [@media(max-height:500px)]:col-span-full [@media(max-height:500px)]:pb-2">
        <h1 tabIndex={-1} ref={heading} id="live-room" className="text-lede font-bold outline-none">Mock interview</h1>
        <p className="flex items-center gap-2 rounded-full bg-pine-key px-3 py-1.5 text-meta font-semibold tabular-nums">
          <span aria-hidden="true" className="size-2 rounded-full bg-coral" />
          Live · {seconds ? `${formatTime(seconds)} left` : "Wrapping up…"}
        </p>
        <p role="status" className="sr-only">{timeNotice}</p>
      </header>
      <div className="relative">
        <InterviewerTile speaking={speaking} take={take} paused={paused} />
        <div className="mt-2 ml-auto w-[42%] max-w-[180px] sm:absolute sm:right-4 sm:bottom-4 sm:mt-0 sm:w-[24%] [@media(max-height:500px)]:absolute [@media(max-height:500px)]:right-3 [@media(max-height:500px)]:bottom-3 [@media(max-height:500px)]:mt-0 [@media(max-height:500px)]:w-[24%]">
          <CameraPreview stream={stream} />
        </div>
      </div>
      <div className="space-y-3 pt-3 min-[980px]:pt-0 [@media(max-height:500px)]:pt-0">
        {captions ? (
          <div className="min-[980px]:[&>section]:min-h-40 [@media(max-height:500px)]:max-h-[calc(100dvh-15rem)] [@media(max-height:500px)]:overflow-y-auto">
            <CaptionStrip final={final} partial={partial} />
          </div>
        ) : null}
        <CallToolbar muted={muted} captions={captions} paused={paused}
          onMute={() => { onMute(!muted); setMuted(!muted); }}
          onCaptions={() => setCaptions(!captions)}
          onPause={() => setPaused(!paused)}
          onEnd={onEnd} />
      </div>
    </section>
  );
}
