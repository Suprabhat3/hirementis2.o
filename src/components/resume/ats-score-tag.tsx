import { atsScoreWord } from "@/modules/resumes/types";

const TONE = {
  strong: "bg-mint-wash text-pine-ink",
  fair: "bg-sunken text-ink",
  "needs work": "bg-copper-wash text-copper-ink",
} as const;

/** "78 · strong": an ATS score always travels with its word (DESIGN.md › Feedback). */
export function AtsScoreTag({ score, className = "" }: { score: number; className?: string }) {
  const word = atsScoreWord(score);
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-[10px] px-2.5 py-1 text-sm font-semibold tabular-nums whitespace-nowrap forced-colors:border forced-colors:border-[CanvasText] ${TONE[word]} ${className}`}>
      <span className="sr-only">ATS score </span>
      <span className="font-display font-bold">{score}</span>
      <span className="sr-only"> out of 100,</span>
      <span aria-hidden="true">·</span>
      <span>{word}</span>
    </span>
  );
}
