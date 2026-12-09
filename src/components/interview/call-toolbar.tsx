"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";

// Toggles keep a fixed name; aria-pressed carries the state, shown as a mint key (DESIGN.md, Interview call).
// The toolbar is `.on-dark`, so focus rings are mint.
const keyStyle = "min-h-12 rounded-well bg-pine-key px-3 py-2 text-meta font-semibold text-on-dark hover:bg-pine aria-pressed:bg-mint aria-pressed:text-pine-ink aria-pressed:hover:bg-mint-wash";

export function CallToolbar({ muted, captions, paused, onMute, onCaptions, onPause, onEnd }: {
  muted: boolean; captions: boolean; paused: boolean;
  onMute(): void; onCaptions(): void; onPause(): void; onEnd(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [tab, setTab] = useState(0);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
      : event.key === "ArrowRight" ? (index + 1) % buttons.length
        : event.key === "ArrowLeft" ? (index - 1 + buttons.length) % buttons.length : -1;
    if (next < 0) return;
    event.preventDefault();
    buttons[next].focus();
  }

  return (
    <>
      <div role="toolbar" aria-label="Interview controls" className="on-dark flex flex-wrap gap-2" onKeyDown={navigate}>
        <button type="button" tabIndex={tab === 0 ? 0 : -1} onFocus={() => setTab(0)}
          className={keyStyle} aria-pressed={muted} onClick={onMute}>Mute microphone</button>
        <button type="button" tabIndex={tab === 1 ? 0 : -1} onFocus={() => setTab(1)}
          className={keyStyle} aria-pressed={captions} onClick={onCaptions}>Captions</button>
        <button type="button" tabIndex={tab === 2 ? 0 : -1} onFocus={() => setTab(2)}
          className={keyStyle} aria-pressed={paused} onClick={onPause}>Pause motion</button>
        <button type="button" tabIndex={tab === 3 ? 0 : -1} onFocus={() => setTab(3)}
          className="min-h-12 rounded-well bg-coral px-4 py-2 text-meta font-bold text-paper hover:bg-coral/85 sm:ml-auto"
          onClick={() => dialog.current?.showModal()}>End interview</button>
      </div>
      <dialog ref={dialog} aria-labelledby={title} className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-paper bg-paper p-6 text-ink backdrop:bg-stage/65">
        <h2 id={title} className="text-heading leading-snug font-bold">End this interview?</h2>
        <p className="mt-2 text-ink-2">We’ll save the conversation so far.</p>
        <form method="dialog" className="mt-5 flex flex-wrap gap-2">
          <button className="btn btn-clay" autoFocus>Keep going</button>
          <button type="button" className="btn btn-pine" onClick={() => { dialog.current?.close(); onEnd(); }}>End interview</button>
        </form>
      </dialog>
    </>
  );
}
