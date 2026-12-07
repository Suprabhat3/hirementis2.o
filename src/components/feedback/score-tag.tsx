import type { ScoreTone } from "@/modules/feedback/config";
import { formatScore, scoreWord } from "@/modules/feedback/scoring";

const toneStyle: Record<ScoreTone, string> = {
  met: "bg-mint-wash text-pine-ink",
  fair: "bg-sunken text-ink",
  gap: "bg-copper-wash text-copper-ink",
};

/** "8.2 · strong" — a score always travels with its word (DESIGN.md › Feedback). */
export function ScoreTag({ score, size = "md", className = "" }: { score: number; size?: "md" | "lg"; className?: string }) {
  const { word, tone } = scoreWord(score);
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-chip font-semibold tabular-nums whitespace-nowrap forced-colors:border forced-colors:border-[CanvasText] ${toneStyle[tone]} ${size === "lg" ? "px-3.5 py-1.5 text-base" : "px-3 py-1 text-sm"} ${className}`}
    >
      <span className="font-display font-bold">{formatScore(score)}</span>
      <span aria-hidden="true">·</span>
      <span>{word}</span>
      <span className="sr-only"> out of 10</span>
    </span>
  );
}

/** "+1.2" / "−0.4" / "no change", for comparisons with an earlier attempt. */
export function Change({ value, unit = "", invert = false, className = "" }: { value: number; unit?: string; invert?: boolean; className?: string }) {
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return <span className={`text-sm text-ink-2 ${className}`}>no change</span>;
  const better = invert ? rounded < 0 : rounded > 0;
  return (
    <span className={`text-sm font-semibold tabular-nums ${better ? "text-pine-ink" : "text-copper-ink"} ${className}`}>
      {rounded > 0 ? "+" : "−"}{Math.abs(rounded)}{unit}
    </span>
  );
}
