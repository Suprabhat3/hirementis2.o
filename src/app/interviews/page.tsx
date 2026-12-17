import Link from "next/link";
import { Suspense } from "react";

import { Illustration } from "@/components/art/illustration";
import { ScoreTag } from "@/components/feedback/score-tag";
import { HEADLINE } from "@/components/app/app-shell";
import { InterviewSuggestion } from "@/components/interview/interview-suggestion";
import { InterviewColumns, ProgressSummary, StartInterviewCard } from "@/components/interview/interview-rail";
import { BackLink, LearningFallback } from "@/components/learning/learning-shell";
import { getInterviewProvider } from "@/lib/interview-provider";
import { getCreditBalance } from "@/modules/credits/service";
import { interviewTypeLabel, VAPI_UNAVAILABLE } from "@/modules/interviews/config";
import { interviewProgress } from "@/modules/feedback/queries";
import { interviewCreditLine, listInterviews, openInterview, requireInterviewUser, suggestedInterview } from "@/modules/interviews/queries";

import { interviewStatusLabel } from "./status-labels";

export default function InterviewsPage() {
  return <Suspense fallback={<LearningFallback />}><InterviewHistory /></Suspense>;
}

async function InterviewHistory() {
  const user = await requireInterviewUser();
  const available = Boolean(getInterviewProvider());
  const [history, balance, open, progress, suggestion] = await Promise.all([
    listInterviews(user.id), getCreditBalance(user.id), openInterview(user.id), interviewProgress(user.id),
    available ? suggestedInterview(user.id) : null,
  ]);
  const creditLine = available ? interviewCreditLine(balance, user.timezone) : VAPI_UNAVAILABLE;
  const canStart = available && balance.interviews.left > 0;
  const openHref = open ? `/interviews/${open.id}` : null;
  const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: user.timezone });
  return (
    <>
      <BackLink href="/dashboard">Back to dashboard</BackLink>
      <InterviewColumns
        railLabel="Start and track your interviews"
        rail={
          <>
            <StartInterviewCard openHref={openHref} canStart={canStart} creditLine={creditLine} />
            {suggestion && !open ? (
              <InterviewSuggestion itemId={suggestion.id} title={suggestion.libraryModule.title} creditLine={creditLine}
                canStart={canStart} suggested compact />
            ) : null}
            <ProgressSummary progress={progress} timeZone={user.timezone} />
          </>
        }
      >
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className={HEADLINE}>Mock interviews</h1>
            <p className="mt-3 max-w-[60ch] text-strong text-ink-2">
              Practise out loud with an AI interviewer, then get a scored report on every answer.
            </p>
          </div>
          {/* Below 980px the rail follows the history, so the next step stays up here. */}
          {openHref ? <Link className="btn btn-pine min-[980px]:hidden" href={openHref}>Open current interview</Link>
            : canStart ? <Link className="btn btn-pine min-[980px]:hidden" href="/interviews/new">New interview</Link>
              : null}
        </header>
        <section aria-labelledby="interview-history">
          <h2 id="interview-history" className="mb-3 text-heading leading-snug font-bold text-ink">Interview history</h2>
          {history.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-paper bg-paper">
              {history.map((interview) => (
                <li key={interview.id}>
                  <Link href={`/interviews/${interview.id}`}
                    className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4 hover:bg-paper-tint">
                    <div className="min-w-0">
                      <p className="wrap-anywhere font-bold text-ink">{interview.focus ?? `${interviewTypeLabel(interview.type)} interview`}</p>
                      <p className="mt-0.5 text-sm text-ink-2">
                        {interviewTypeLabel(interview.type)} · {interview.durationMin} min ·{ " " }
                        <time dateTime={interview.createdAt.toISOString()}>{dateFormat.format(interview.createdAt)}</time>
                      </p>
                    </div>
                    {interview.report?.status === "DONE" && interview.report.overallScore !== null ? (
                      <ScoreTag score={interview.report.overallScore} />
                    ) : (
                      <span className="rounded-full bg-sunken px-3 py-1 text-sm font-semibold text-ink-2">
                        {interview.report?.status === "PENDING" || interview.report?.status === "PROCESSING" ? "Writing report"
                          : interviewStatusLabel(interview.status)}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-4 rounded-paper bg-paper px-6 py-10 text-center shadow-paper sm:flex-row sm:text-left">
              <Illustration name="empty-no-reports" className="w-36 shrink-0" />
              <div>
                <p className="font-semibold text-ink">No interviews yet</p>
                <p className="mt-1 max-w-[48ch] text-ink-2">
                  After each mock interview you’ll get a report here: a score for every answer, what to try next time, and how your delivery came across.
                </p>
              </div>
            </div>
          )}
        </section>
      </InterviewColumns>
    </>
  );
}
