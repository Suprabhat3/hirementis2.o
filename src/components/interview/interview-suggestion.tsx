import Link from "next/link";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";

import { Illustration } from "@/components/art/illustration";
import { Icon } from "@/components/ui/icon";

/**
 * A topic interview you've earned, on dark stage clay (DESIGN.md: dark clay is
 * for the interview). Wide: the stage art beside the text. Compact (a side
 * rail): stacked.
 */
export function InterviewSuggestion({ itemId, title, creditLine, canStart, suggested = false, compact = false }: {
  itemId: string; title: string; creditLine: string; canStart: boolean; suggested?: boolean; compact?: boolean;
}) {
  return (
    <section
      aria-labelledby={`interview-${itemId}`}
      className={`on-dark flex gap-5 rounded-card bg-pine-deep p-6 text-on-dark shadow-clay-dark forced-colors:border forced-colors:border-[CanvasText] ${
        compact ? "flex-col" : "flex-col sm:flex-row sm:items-center sm:p-7"
      }`}
    >
      <Illustration name="interview-stage" className={compact ? "w-full max-w-[240px]" : "w-full max-w-[220px] shrink-0"} />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <h2 id={`interview-${itemId}`} className="text-lede leading-snug font-bold wrap-anywhere text-on-dark">
          Practice a topic interview on {title}
        </h2>
        <p className="text-sm text-on-dark-muted">
          {suggested ? "Suggested from your roadmap · " : ""}
          {creditLine}
        </p>
        {canStart ? (
          <Link className={`btn btn-clay mt-3 ${compact ? "w-full" : ""}`} href={`/interviews/new?item=${encodeURIComponent(itemId)}`}>
            Choose length
            <Icon icon={ArrowRight02Icon} size={18} aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </section>
  );
}
