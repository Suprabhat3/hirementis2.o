"use client";

import { useEffect, useRef, useState } from "react";

export function stopMedia(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function MicCheck({ disabled }: { disabled: boolean }) {
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");
  const meter = useRef<HTMLMeterElement>(null);

  useEffect(() => {
    if (!enabled || disabled) return;
    let disposed = false;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    let frame = 0;
    const meterElement = meter.current;

    async function check() {
      try {
        const audio = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (disposed) return stopMedia(audio);
        stream = audio;
        context = new AudioContext();
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        context.createMediaStreamSource(audio).connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        function update() {
          analyser.getFloatTimeDomainData(samples);
          const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
          if (meterElement) meterElement.value = Math.min(1, rms * 8);
          frame = window.requestAnimationFrame(update);
        }
        update();
        setMessage("Microphone on. Speak to check the level.");
      } catch {
        if (!disposed) {
          setEnabled(false);
          setMessage("Couldn’t access the microphone. Check your browser permissions and try again.");
        }
      }
    }
    void check();
    return () => {
      disposed = true;
      stopMedia(stream);
      if (context) void context.close().catch(() => {});
      window.cancelAnimationFrame(frame);
      if (meterElement) meterElement.value = 0;
    };
  }, [disabled, enabled]);

  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="btn btn-clay self-start" disabled={disabled} onClick={() => {
        setMessage(enabled ? "" : "Checking microphone access…");
        setEnabled(!enabled);
      }}>
        {enabled && !disabled ? "Stop mic check" : "Check microphone"}
      </button>
      <meter ref={meter} aria-label="Microphone level" min={0} max={1} defaultValue={0} className="h-3 w-full accent-pine" />
      {!disabled && message ? <p role="status" className="text-sm text-ink-2">{message}</p> : null}
    </div>
  );
}
