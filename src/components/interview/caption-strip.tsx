import type { Caption } from "@/lib/interview-provider/types";

function CaptionLine({ line }: { line: Caption }) {
  return (
    <p className="wrap-anywhere"><span className="font-bold">{line.speaker === "INTERVIEWER" ? "Interviewer" : "You"}: </span>{line.text}</p>
  );
}

export function CaptionStrip({ final, partial }: { final: Caption | null; partial: Caption | null }) {
  return (
    <section aria-label="Live captions" className="space-y-1 rounded-well bg-paper px-4 py-3 text-ink">
      <div role="log" aria-live="polite" aria-atomic="true">
        {final ? <CaptionLine line={final} /> : <p className="text-ink-2">Captions appear as you speak.</p>}
      </div>
      {partial && partial.text !== final?.text ? <div aria-hidden="true" className="text-ink-2"><CaptionLine line={partial} /></div> : null}
    </section>
  );
}
