import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Illustration } from "@/components/art/illustration";
import { HEADLINE } from "@/components/app/app-shell";
import { HowItWorks, InterviewColumns, InterviewFacts, type InterviewStep } from "@/components/interview/interview-rail";
import { BackLink, LearningFallback } from "@/components/learning/learning-shell";
import { AutoRefresh } from "@/components/roadmap/auto-refresh";
import { getDatabase } from "@/lib/db";
import { getInterviewProvider } from "@/lib/interview-provider";
import { INTERVIEW_CHARGE_AFTER_SECONDS } from "@/modules/credits/plans";
import { getCreditBalance } from "@/modules/credits/service";
import { REPORT_NOTHING_ASKED, REPORT_TOO_SHORT } from "@/modules/feedback/config";
import { loadReport } from "@/modules/feedback/queries";
import { formatTime, interviewTypeLabel, VAPI_UNAVAILABLE } from "@/modules/interviews/config";
import { interviewCredit, interviewCreditLine, interviewView, requireInterviewUser } from "@/modules/interviews/queries";

import { CancelInterviewForm, InterviewLobby } from "./lobby";
import { ReportView } from "./report/report-view";
import { interviewStatusLabel } from "../status-labels";
import { RetryReportForm } from "./report/retry-report";

type Props = { params: Promise<{ id: string }> };

export default function InterviewPage({ params }: Props) {
  return <Suspense fallback={<LearningFallback />}><InterviewDetails params={params} /></Suspense>;
}

async function InterviewDetails({ params }: Props) {
  const { id } = await params;
  const user = await requireInterviewUser(`/interviews/${id}`);
  const interview = await interviewView(user.id, id);
  if (!interview) notFound();

  const title = `${interviewTypeLabel(interview.type)} interview`;
  const description = `${interview.durationMin} minutes${interview.focus ? ` · ${interview.focus}` : ""}`;
  const credit = await interviewCredit(getDatabase(), id);
  const refunded = credit?.status === "REFUNDED";
  const settled = credit?.status === "CHARGED" || refunded;
  const creditText = refunded ? "Your interview credit was given back." : "1 interview credit used.";
  const report = interview.status === "COMPLETED" ? await loadReport(user.id, id) : null;

  if (report?.status === "DONE") {
    const [balance, activeRoadmaps] = await Promise.all([
      getCreditBalance(user.id),
      getDatabase().roadmap.count({ where: { userId: user.id, status: "ACTIVE" } }),
    ]);
    const canRetake = Boolean(getInterviewProvider()) && balance.interviews.left > 0;
    const retakeHref = interview.type === "TECHNICAL" && interview.roadmapItemId
      ? `/interviews/new?item=${encodeURIComponent(interview.roadmapItemId)}`
      : `/interviews/new?${new URLSearchParams({ type: interview.type, minutes: String(interview.durationMin), ...(interview.focus ? { topic: interview.focus } : {}) })}`;
    return (
      <>
        <BackLink href="/interviews">Back to interviews</BackLink>
        <ReportView
          interview={interview}
          report={report}
          timeZone={user.timezone}
          retake={{ href: canRetake ? retakeHref : null, creditLine: interviewCreditLine(balance, user.timezone) }}
          hasActiveRoadmap={activeRoadmaps > 0}
        />
      </>
    );
  }

  const step: InterviewStep | undefined = ({ PLANNING: 1, READY: 2, IN_PROGRESS: 3, PROCESSING: 4, COMPLETED: 4 } as const)[
    interview.status as "PLANNING"
  ];
  const facts = [
    { term: "Type", value: interviewTypeLabel(interview.type) },
    { term: "Length", value: `${interview.durationMin} minutes` },
    ...(interview.focus ? [{ term: "Focus", value: interview.focus }] : []),
    { term: "Status", value: interviewStatusLabel(interview.status) },
    { term: "Credit", value: refunded ? "Given back" : settled ? "1 used" : "1 reserved" },
  ];

  return (
    <>
      <BackLink href="/interviews">Back to interviews</BackLink>
      {interview.status === "READY" && getInterviewProvider() ? (
        <InterviewLobby id={id} type={interview.type} focus={interview.focus} durationMin={interview.durationMin}
          attempts={interview.connectAttempts} callPending={Boolean(interview.callToken)} />
      ) : (
        <InterviewColumns railLabel="About this interview"
          rail={<><InterviewFacts facts={facts} />{step ? <HowItWorks current={step} /> : null}</>}>
          <header>
            <h1 className={`${HEADLINE} wrap-anywhere`}>{title}</h1>
            <p className="mt-3 text-strong wrap-anywhere text-ink-2">{description}</p>
          </header>
          <section className="space-y-3 rounded-paper bg-paper p-5 sm:p-6">
            {interview.status === "PLANNING" ? (
              <>
                <div role="status"><h2 className="text-heading leading-snug font-bold text-ink">Preparing your interview</h2></div>
                <p className="text-ink-2">One credit is reserved. You can leave this page while we prepare your questions.</p>
                <AutoRefresh stalledMessage="Preparation is taking longer than usual. Refresh to check again." />
                <CancelInterviewForm id={id} />
              </>
            ) : interview.status === "READY" ? (
              <>
                <h2 className="text-heading leading-snug font-bold text-ink">{VAPI_UNAVAILABLE}</h2>
                <CancelInterviewForm id={id} />
              </>
            ) : interview.status === "IN_PROGRESS" || interview.status === "PROCESSING" ? (
              <>
                <div role="status">
                  <h2 className="text-heading leading-snug font-bold text-ink">
                    {interview.status === "IN_PROGRESS" ? "This call was interrupted" : "Saving your interview"}
                  </h2>
                </div>
                <p className="text-ink-2">
                  {interview.status === "IN_PROGRESS"
                    ? "If the call is still open in another tab, continue there. Once it ends, we’ll save what we have."
                    : "Your transcript will appear here once it’s ready."}
                </p>
                <AutoRefresh key={interview.status} giveUpMs={(interview.durationMin + 25) * 60_000}
                  stalledMessage="Saving is taking longer than usual. Refresh to check again." />
              </>
            ) : interview.status === "COMPLETED" ? (
              report?.status === "PENDING" || report?.status === "PROCESSING" ? (
                <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
                  <Illustration name="report-writing" className="w-40 shrink-0" />
                  <div className="space-y-2">
                    <div role="status"><h2 className="text-heading leading-snug font-bold text-ink">Writing your report</h2></div>
                    <p className="text-ink-2">
                      We’re scoring each answer and checking your delivery. It usually takes about a minute, and we’ll email you when it’s ready.
                    </p>
                    <AutoRefresh giveUpMs={10 * 60_000} stalledMessage="Your report is taking longer than usual. Refresh to check again." />
                  </div>
                </div>
              ) : report?.status === "FAILED" ? (
                <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
                  <Illustration name="state-error" className="w-32 shrink-0" />
                  <div className="space-y-3">
                    <h2 className="text-heading leading-snug font-bold text-ink">{report.error === REPORT_NOTHING_ASKED ? "No report for this call" : "We couldn’t write your report"}</h2>
                    {report.error ? <p className="text-ink-2">{report.error}</p> : null}
                    {settled ? <p className="text-ink-2">{creditText}</p> : null}
                    {report.error === REPORT_NOTHING_ASKED ? null : <RetryReportForm sessionId={id} />}
                  </div>
                </div>
              ) : (
                <>
                  <h2 className="text-heading leading-snug font-bold text-ink">Interview complete</h2>
                  <p className="text-ink-2">{formatTime(interview.connectedSec ?? 0)} connected{settled ? ` · ${creditText}` : ""}</p>
                  <p className="text-ink-2">
                    {(interview.connectedSec ?? 0) < INTERVIEW_CHARGE_AFTER_SECONDS ? REPORT_TOO_SHORT : "This interview finished before feedback reports were available."}
                  </p>
                  {interview.audioFileId ? <a href={`/interviews/${id}/recording`} className="quiet-link">Open audio recording</a> : null}
                </>
              )
            ) : (
              <>
                <h2 className="text-heading leading-snug font-bold text-ink">{`Interview ${interviewStatusLabel(interview.status).toLowerCase()}`}</h2>
                {interview.failureReason ? <p className="text-ink-2">{interview.failureReason}</p> : null}
                {settled ? <p className="text-ink-2">{creditText}</p> : null}
                <Link className="btn btn-clay" href="/interviews/new">Choose another interview</Link>
              </>
            )}
          </section>
          {interview.status === "COMPLETED" || interview.turns.length ? (
            <section aria-labelledby="transcript-title">
              <h2 id="transcript-title" className="mb-3 text-heading leading-snug font-bold text-ink">Transcript</h2>
              {interview.turns.length ? (
                <ol className="divide-y divide-line rounded-paper bg-paper px-5 sm:px-6">
                  {interview.turns.map((turn) => (
                    <li className="py-4" key={turn.index}>
                      <div className="mb-1 flex gap-3 text-sm">
                        <span className="font-bold text-ink">{turn.speaker === "INTERVIEWER" ? "Interviewer" : "You"}</span>
                        <span className="tabular-nums text-ink-2">{formatTime(Math.floor(turn.startMs / 1000))}</span>
                      </div>
                      <p className="wrap-anywhere whitespace-pre-wrap text-ink-2">{turn.text}</p>
                    </li>
                  ))}
                </ol>
              ) : <p className="text-ink-2">There’s no transcript for this call.</p>}
            </section>
          ) : null}
        </InterviewColumns>
      )}
    </>
  );
}
