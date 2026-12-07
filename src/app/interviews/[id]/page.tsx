import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BackLink, LearningFallback } from "@/components/learning/learning-shell";
import { AutoRefresh } from "@/components/roadmap/auto-refresh";
import { getDatabase } from "@/lib/db";
import { getInterviewProvider } from "@/lib/interview-provider";
import { formatTime, interviewTypeLabel, VAPI_UNAVAILABLE } from "@/modules/interviews/config";
import { interviewCredit, interviewView, requireInterviewUser } from "@/modules/interviews/queries";

import { CancelInterviewForm, InterviewLobby } from "./lobby";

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

  return (
    <>
      <BackLink href="/interviews">Back to interviews</BackLink>
      {interview.status === "READY" && getInterviewProvider() ? (
        <InterviewLobby id={id} type={interview.type} focus={interview.focus} durationMin={interview.durationMin}
          attempts={interview.connectAttempts} callPending={Boolean(interview.callToken)} />
      ) : (
        <div className="mt-6 flex w-full max-w-[760px] flex-col gap-5">
          <header>
            <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">{title}</h1>
            <p className="mt-2 wrap-anywhere text-ink-2">{description}</p>
          </header>
          <section className="space-y-3 rounded-paper bg-paper p-5 sm:p-6">
            {interview.status === "PLANNING" ? (
              <>
                <h2 role="status" className="text-xl font-bold text-ink">Preparing your interview</h2>
                <p className="text-ink-2">One credit is reserved. You can leave this page while we prepare your questions.</p>
                <AutoRefresh stalledMessage="Preparation is taking longer than usual. Refresh to check again." />
                <CancelInterviewForm id={id} />
              </>
            ) : interview.status === "READY" ? (
              <>
                <h2 className="text-xl font-bold text-ink">{VAPI_UNAVAILABLE}</h2>
                <CancelInterviewForm id={id} />
              </>
            ) : interview.status === "IN_PROGRESS" || interview.status === "PROCESSING" ? (
              <>
                <h2 role="status" className="text-xl font-bold text-ink">
                  {interview.status === "IN_PROGRESS" ? "This call was interrupted" : "Saving your interview"}
                </h2>
                <p className="text-ink-2">
                  {interview.status === "IN_PROGRESS"
                    ? "If the call is still open in another tab, continue there. Once it ends, we’ll save what we have."
                    : "Your transcript will appear here once it’s ready."}
                </p>
                <AutoRefresh key={interview.status} giveUpMs={(interview.durationMin + 25) * 60_000}
                  stalledMessage="Saving is taking longer than usual. Refresh to check again." />
              </>
            ) : interview.status === "COMPLETED" ? (
              <>
                <h2 className="text-xl font-bold text-ink">Interview complete</h2>
                <p className="text-ink-2">{formatTime(interview.connectedSec ?? 0)} connected{settled ? ` · ${creditText}` : ""}</p>
                {interview.audioFileId ? <a href={`/interviews/${id}/recording`} className="quiet-link">Open audio recording</a>
                  : <p className="text-sm text-ink-2">Audio recording unavailable.</p>}
                <p className="text-sm text-ink-2">Your feedback report arrives in a later update.</p>
              </>
            ) : (
              <>
                <h2 className="text-xl font-bold text-ink">{interview.status === "ABANDONED" ? "Interview cancelled" : "Interview could not finish"}</h2>
                {interview.failureReason ? <p className="text-ink-2">{interview.failureReason}</p> : null}
                {settled ? <p className="text-ink-2">{creditText}</p> : null}
                <Link className="btn btn-clay" href="/interviews/new">Choose another interview</Link>
              </>
            )}
          </section>
          {interview.status === "COMPLETED" || interview.turns.length ? (
            <section aria-labelledby="transcript-title">
              <h2 id="transcript-title" className="mb-3 text-xl font-bold text-ink">Transcript</h2>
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
        </div>
      )}
    </>
  );
}
