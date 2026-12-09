"use client";

import { createContext, memo, type ReactNode, type RefObject, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { formatTime } from "@/modules/interviews/config";

/**
 * Synced playback for the report (docs/PHASE_8_PLAN.md § 5): one native audio
 * player, a transcript that highlights the line being played, and "Play from
 * here" buttons that seek it. Without a recording everything still renders,
 * just without the seek controls.
 */

type Playback = {
  available: boolean;
  currentMs: number;
  playing: boolean;
  follow: boolean;
  setFollow: (follow: boolean) => void;
  seek: (ms: number) => void;
  audioRef: React.RefObject<HTMLAudioElement | null>;
};

const PlaybackContext = createContext<Playback | null>(null);

function usePlayback() {
  const playback = useContext(PlaybackContext);
  if (!playback) throw new Error("Playback components must sit inside <PlaybackProvider>.");
  return playback;
}

export function PlaybackProvider({ available, children }: { available: boolean; children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentMs, setCurrentMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [follow, setFollow] = useState(true);

  const seek = useCallback((ms: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, ms / 1000);
    setCurrentMs(ms);
    void audio.play().catch(() => {});
  }, []);

  const value = useMemo(() => ({ available, currentMs, playing, follow, setFollow, seek, audioRef }),
    [available, currentMs, playing, follow, seek]);

  return (
    <PlaybackContext.Provider value={value}>
      {available ? <AudioEvents onTime={setCurrentMs} onPlaying={setPlaying} /> : null}
      {children}
    </PlaybackContext.Provider>
  );
}

/** Wires the audio element's events to state once it exists. */
function AudioEvents({ onTime, onPlaying }: { onTime: (ms: number) => void; onPlaying: (playing: boolean) => void }) {
  const { audioRef } = usePlayback();
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const time = () => onTime(Math.round(audio.currentTime * 1000));
    const play = () => onPlaying(true);
    const stop = () => onPlaying(false);
    audio.addEventListener("timeupdate", time);
    audio.addEventListener("seeked", time);
    audio.addEventListener("play", play);
    audio.addEventListener("pause", stop);
    audio.addEventListener("ended", stop);
    return () => {
      audio.removeEventListener("timeupdate", time);
      audio.removeEventListener("seeked", time);
      audio.removeEventListener("play", play);
      audio.removeEventListener("pause", stop);
      audio.removeEventListener("ended", stop);
    };
  }, [audioRef, onTime, onPlaying]);
  return null;
}

/** Sticky bar with the native player (keyboard and screen reader friendly as is) and the Follow audio toggle. */
export function AudioBar({ src }: { src: string }) {
  const { audioRef, follow, setFollow } = usePlayback();
  const [failed, setFailed] = useState(false);
  return (
    <div className="sticky top-2 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-tile bg-raised px-4 py-3 shadow-clay-2 sm:px-5">
      <p className="text-sm font-bold text-ink">Recording</p>
      {failed ? (
        <p role="status" className="min-w-0 flex-1 text-sm text-ink-2">The recording couldn’t load. Refresh the page to try again.</p>
      ) : (
        // The transcript below is the text alternative for this audio.
        <audio ref={audioRef} src={src} controls preload="metadata" onError={() => setFailed(true)}
          className="h-11 min-w-0 flex-1 basis-56" aria-label="Interview recording" />
      )}
      <button type="button" aria-pressed={follow} onClick={() => setFollow(!follow)}
        className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${follow ? "bg-mint-wash text-pine-ink" : "bg-ground text-ink-2 shadow-clay-press"}`}>
        <span aria-hidden="true" className={`size-2.5 rounded-full ${follow ? "bg-pine" : "bg-line-strong"}`} />
        Follow audio
      </button>
    </div>
  );
}

export function PlayFrom({ ms, label = "Play from here" }: { ms: number | null; label?: string }) {
  const { available, seek } = usePlayback();
  if (!available || ms === null) return null;
  return (
    <button type="button" className="btn btn-clay" onClick={() => seek(ms)}>
      {label} <span className="font-semibold text-ink-2 tabular-nums">{formatTime(Math.floor(ms / 1000))}</span>
    </button>
  );
}

export type TranscriptLine = { index: number; speaker: "INTERVIEWER" | "CANDIDATE"; text: string; startMs: number; questionId: string | null };

/**
 * The transcript, grouped by plan question. The line being played is marked
 * and, while Follow audio is on and the audio plays, kept in view inside its
 * own scroll box (never the page). Timestamps are the seek buttons, so the
 * text itself stays selectable.
 */
export function SyncedTranscript({ lines, questions }: { lines: TranscriptLine[]; questions: { id: string; number: number }[] }) {
  const { available, currentMs, playing, follow, seek } = usePlayback();
  const boxRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLLIElement>(null);
  const reduceMotion = useRef(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    reduceMotion.current = query.matches;
    const change = () => { reduceMotion.current = query.matches; };
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);

  // The last line that started at or before the playhead.
  const active = useMemo(() => {
    if (!available || (!playing && currentMs === 0)) return -1;
    let low = 0;
    let high = lines.length - 1;
    let found = -1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (lines[middle].startMs <= currentMs) { found = middle; low = middle + 1; } else { high = middle - 1; }
    }
    return found;
  }, [available, currentMs, playing, lines]);

  useEffect(() => {
    const box = boxRef.current;
    const line = activeRef.current;
    if (!follow || !playing || !box || !line) return;
    const top = line.offsetTop - box.clientHeight / 3;
    box.scrollTo({ top: Math.max(0, top), behavior: reduceMotion.current ? "auto" : "smooth" });
  }, [active, follow, playing]);

  // Question headings depend only on the lines, so work them out once rather than on every timeupdate.
  const rows = useMemo(() => {
    const numbers = new Map(questions.map((question) => [question.id, question.number]));
    return lines.map((line, position) => ({
      line,
      heading: line.questionId && line.questionId !== lines[position - 1]?.questionId ? numbers.get(line.questionId) : undefined,
    }));
  }, [lines, questions]);

  return (
    <div ref={boxRef} role="region" tabIndex={0} aria-label="Transcript"
      className="relative max-h-[min(36rem,70dvh)] overflow-y-auto overscroll-contain rounded-paper bg-paper shadow-paper">
      <ol className="px-2 py-2 sm:px-3">
        {rows.map(({ line, heading }, position) => (
          <TranscriptRow key={line.index} line={line} heading={heading} current={position === active}
            itemRef={position === active ? activeRef : undefined} available={available} seek={seek} />
        ))}
      </ol>
    </div>
  );
}

/** Memoised so a playhead tick re-renders only the rows whose `current` changed. */
const TranscriptRow = memo(function TranscriptRow({ line, heading, current, itemRef, available, seek }: {
  line: TranscriptLine; heading: number | undefined; current: boolean;
  itemRef: RefObject<HTMLLIElement | null> | undefined; available: boolean; seek: (ms: number) => void;
}) {
  const time = formatTime(Math.floor(line.startMs / 1000));
  return (
    <li ref={itemRef} aria-current={current ? "true" : undefined}
      className={`rounded-well px-3 py-3 transition-colors duration-150 ${current ? "bg-mint-wash" : ""}`}>
      {heading ? <p className="mb-2 text-xs font-bold tracking-wide text-ink-3 uppercase">Question {heading}</p> : null}
      <div className="flex items-center gap-2 text-sm">
        <span className={`font-bold ${line.speaker === "CANDIDATE" ? "text-pine-ink" : "text-ink"}`}>
          {line.speaker === "INTERVIEWER" ? "Interviewer" : "You"}
        </span>
        {available ? (
          <button type="button" onClick={() => seek(line.startMs)} aria-label={`Play from ${time}`}
            className="-my-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-chip px-2 text-ink-2 tabular-nums underline decoration-line-strong underline-offset-2 hover:text-ink">
            {time}
          </button>
        ) : (
          <span className="text-ink-2 tabular-nums">{time}</span>
        )}
      </div>
      <p className={`mt-1 wrap-anywhere whitespace-pre-wrap leading-relaxed ${current ? "text-pine-ink" : "text-ink-2"}`}>{line.text}</p>
    </li>
  );
});
