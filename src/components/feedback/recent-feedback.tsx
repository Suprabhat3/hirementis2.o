import Link from "next/link";

import { ScoreTag } from "@/components/feedback/score-tag";
import { verdictLabel } from "@/modules/feedback/scoring";
import { interviewTypeLabel } from "@/modules/interviews/config";

/** Dashboard card for the latest interview report (docs/PHASE_8_PLAN.md § 5): the score, the verdict and the first fix. */
export function RecentFeedback({ feedback, timeZone }: {
  feedback: {
    id: string; type: string; focus: string | null; createdAt: Date; overallScore: number; verdict: string | null;
    firstFix: { point: string; how: string } | null;
  };
  timeZone: string;
}) {
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone }).format(feedback.createdAt);
  return (
    <section aria-labelledby="recent-feedback" className="flex flex-col gap-4 rounded-paper bg-paper p-5 shadow-paper sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-pine-ink">Recent feedback</p>
          <h2 id="recent-feedback" className="mt-1 text-lg font-bold wrap-anywhere text-ink">
            {feedback.focus ?? `${interviewTypeLabel(feedback.type)} interview`}
          </h2>
          <p className="mt-0.5 text-sm text-ink-2">
            {interviewTypeLabel(feedback.type)} · {date}{verdictLabel(feedback.verdict) ? ` · ${verdictLabel(feedback.verdict)}` : ""}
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
