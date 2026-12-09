import type { Caption } from "@/lib/interview-provider/types";

function CaptionLine({ line }: { line: Caption }) {
  return (
    <p className="wrap-anywhere"><span className="font-bold">{line.speaker === "INTERVIEWER" ? "Interviewer" : "You"}: </span>{line.text}</p>
  );
}

/**
 * Only the interviewer's finished lines go into the live log; the candidate
 * already knows what they said, so their lines are shown but not announced.
 */
export function CaptionStrip({ final, partial }: { final: Caption | null; partial: Caption | null }) {
  const interviewer = final?.speaker === "INTERVIEWER";
  return (
    <section aria-label="Live captions" className="space-y-1 rounded-well bg-paper px-4 py-3 text-ink">
      <div role="log" aria-live="polite" aria-atomic="true">
        {final && interviewer ? <CaptionLine line={final} /> : null}
      </div>
      {final && !interviewer ? <div aria-hidden="true"><CaptionLine line={final} /></div> : null}
      {final ? null : <p className="text-ink-2">Captions appear as you speak.</p>}
      {partial && partial.text !== final?.text ? <div aria-hidden="true" className="text-ink-2"><CaptionLine line={partial} /></div> : null}
    </section>
  );
}
