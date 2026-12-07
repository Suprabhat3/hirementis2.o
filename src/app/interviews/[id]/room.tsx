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

  useEffect(() => {
    heading.current?.focus();
    const timer = window.setInterval(() => {
      setSeconds(Math.max(0, Math.ceil((startedAt + durationMin * 60_000 - Date.now()) / 1000)));
    }, 250);
    return () => window.clearInterval(timer);
  }, [durationMin, startedAt]);

  return (
    <section aria-labelledby="live-room" className="mt-6 w-full max-w-[900px] rounded-[28px] bg-stage p-3 shadow-clay-dark sm:rounded-[36px] sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-3 px-2 pt-1 pb-4 text-on-dark">
        <h1 tabIndex={-1} ref={heading} id="live-room" className="text-lg font-bold outline-none">Mock interview</h1>
        <p className="flex items-center gap-2 rounded-full bg-pine-key px-3 py-1.5 text-sm font-semibold tabular-nums">
          <span aria-hidden="true" className="size-2 rounded-full bg-coral" />
          Live · {formatTime(seconds)} left
        </p>
      </header>
      <div className="relative">
        <InterviewerTile speaking={speaking} take={take} paused={paused} />
        <div className="mt-2 ml-auto w-[42%] max-w-[180px] sm:absolute sm:right-4 sm:bottom-4 sm:mt-0 sm:w-[24%]">
          <CameraPreview stream={stream} />
        </div>
      </div>
      <div className="space-y-3 pt-3">
        {captions ? <CaptionStrip final={final} partial={partial} /> : null}
        <CallToolbar muted={muted} captions={captions} paused={paused}
          onMute={() => { onMute(!muted); setMuted(!muted); }}
          onCaptions={() => setCaptions(!captions)}
          onPause={() => setPaused(!paused)}
          onEnd={onEnd} />
      </div>
    </section>
  );
}
