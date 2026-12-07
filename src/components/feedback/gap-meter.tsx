/**
 * Gap meter (DESIGN.md › Progress): a pressed track, the good range as a faint
 * band between Ink ticks, and the value as a fill that turns copper only when
 * it falls outside that range. Decorative: the row's text says the same thing.
 */
export function GapMeter({ fill, target, good }: { fill: number; target: { from: number; to: number }; good: boolean }) {
  const pct = (value: number) => `${Math.round(Math.min(1, Math.max(0, value)) * 1000) / 10}%`;
  return (
    <div aria-hidden="true" className="relative h-2.5 w-full rounded-full bg-sunken shadow-clay-press forced-colors:border forced-colors:border-[CanvasText]">
      <div className="absolute inset-y-0 rounded-full bg-line/70" style={{ left: pct(target.from), width: pct(target.to - target.from) }} />
      <div className={`absolute inset-y-0 left-0 rounded-full ${good ? "bg-pine" : "bg-copper"}`} style={{ width: pct(Math.max(fill, 0.02)) }} />
      {target.from > 0 ? <span className="absolute -inset-y-1 w-0.5 rounded-full bg-ink" style={{ left: pct(target.from) }} /> : null}
      <span className="absolute -inset-y-1 w-0.5 rounded-full bg-ink" style={{ left: pct(target.to) }} />
    </div>
  );
}
