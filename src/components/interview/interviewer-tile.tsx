"use client";

import Image from "next/image";
import { useEffect, useRef, useSyncExternalStore } from "react";

const takes = ["listening", "speaking-a", "speaking-b"] as const;
const motionQuery = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function InterviewerTile({ speaking, take, paused = false, animate = true }: {
  speaking: boolean; take: 1 | 2; paused?: boolean; animate?: boolean;
}) {
  const reducedMotion = useSyncExternalStore(subscribe, () => window.matchMedia(motionQuery).matches, () => true);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const active = speaking ? take : 0;
  const playVideo = animate && !paused && !reducedMotion;
  const poster = speaking ? "speaking" : "listening";

  useEffect(() => {
    if (!playVideo) return;
    const visible = videos.current[active];
    if (!visible) return;
    visible.currentTime = 0;
    void visible.play().catch(() => {});
    // Keep the outgoing frame moving through the fade, then reset it for its next turn.
    const all = videos.current.slice();
    const fade = window.setTimeout(() => all.forEach((video, index) => {
      if (video && index !== active) {
        video.pause();
        if (video.readyState > 0) video.currentTime = 0;
      }
    }), 150);
    return () => window.clearTimeout(fade);
  }, [active, playVideo]);

  return (
    <div className="relative aspect-video overflow-hidden rounded-tile bg-pine-deep [@media(max-height:500px)]:max-h-[calc(100dvh-6.5rem)]">
      <Image src={`/interview/interviewer-${poster}.webp`} alt="" fill unoptimized
        sizes="(max-width: 880px) 100vw, 880px" className="object-cover" />
      {playVideo ? takes.map((name, index) => (
        <video key={name} ref={(element) => { videos.current[index] = element; }}
          aria-hidden="true" loop muted playsInline preload="auto" poster="/interview/interviewer-listening.webp"
          width="1280" height="720"
          className={`pointer-events-none absolute inset-0 size-full rounded-tile object-cover transition-opacity duration-150 ${index === active ? "opacity-100" : "opacity-0"}`}>
          <source src={`/interview/interviewer-${name}.webm`} type="video/webm" />
          <source src={`/interview/interviewer-${name}.mp4`} type="video/mp4" />
        </video>
      )) : null}
      <span className="absolute bottom-3 left-3 rounded-full bg-stage px-3 py-1 text-label font-semibold text-on-dark sm:bottom-4 sm:left-4">
        AI interviewer{animate ? ` · ${speaking ? "Speaking" : "Listening"}` : ""}
      </span>
    </div>
  );
}
