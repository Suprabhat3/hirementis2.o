import Link from "next/link";

import { Illustration } from "@/components/art/illustration";
import type { ArtName } from "@/components/art/manifest";
import { ScoreTag } from "@/components/feedback/score-tag";
import { verdictLabel } from "@/modules/feedback/scoring";
import { interviewTypeLabel } from "@/modules/interviews/config";

const VERDICT_ART: Record<string, ArtName> = {
  STRONG: "report-verdict-strong",
  LEAN_HIRE: "report-verdict-lean",
  NOT_YET: "report-verdict-not-yet",
};

/** Dashboard card for the latest interview report (docs/PHASE_8_PLAN.md § 5): the score, the verdict and the first fix. */
export function RecentFeedback({ feedback, timeZone }: {
  feedback: {
    id: string; type: string; focus: string | null; createdAt: Date; overallScore: number; verdict: string | null;
    firstFix: { point: string; how: string } | null;
  };
  timeZone: string;
}) {
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone }).format(feedback.createdAt);
  const art = feedback.verdict ? VERDICT_ART[feedback.verdict] : undefined;
  return (
    <section aria-labelledby="recent-feedback" className="flex flex-col gap-4 rounded-paper bg-paper p-5 shadow-paper sm:p-6 forced-colors:border forced-colors:border-[CanvasText]">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {art ? <Illustration name={art} className="hidden w-24 shrink-0 sm:block" /> : null}
        <div className="min-w-0 flex-1">
          <h2 id="recent-feedback" className="text-lede font-bold wrap-anywhere text-ink">
            <span className="sr-only">Latest interview report: </span>
            {feedback.focus ?? `${interviewTypeLabel(feedback.type)} interview`}
          </h2>
          <p className="mt-0.5 text-sm text-ink-2">
            Latest report · {interviewTypeLabel(feedback.type)} · {date}{verdictLabel(feedback.verdict) ? ` · ${verdictLabel(feedback.verdict)}` : ""}
          </p>
        </div>
        <ScoreTag score={feedback.overallScore} size="lg" />
      </div>
      {feedback.firstFix ? (
        <p className="rounded-well bg-mint-wash px-4 py-3 leading-relaxed text-pine-ink">
          <strong>Try next time: {feedback.firstFix.point}.</strong> {feedback.firstFix.how}
        </p>
      ) : null}
      <Link className="quiet-link self-start" href={`/interviews/${feedback.id}`}>Open the full report</Link>
    </section>
  );
}
