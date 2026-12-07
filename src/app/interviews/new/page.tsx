import Link from "next/link";
import { Suspense } from "react";

import { BackLink, LearningFallback } from "@/components/learning/learning-shell";
import { getInterviewProvider } from "@/lib/interview-provider";
import { PLAN_LIMITS } from "@/modules/credits/plans";
import { getCreditBalance } from "@/modules/credits/service";
import { INTERVIEW_LENGTHS, VAPI_UNAVAILABLE } from "@/modules/interviews/config";
import { interviewCreditLine, listInterviewTopics, openInterview, requireInterviewUser } from "@/modules/interviews/queries";

import { NewInterviewForm } from "./new-interview-form";

type Props = { searchParams: Promise<{ item?: string | string[] }> };

export default function NewInterviewPage({ searchParams }: Props) {
  return <Suspense fallback={<LearningFallback />}><NewInterview searchParams={searchParams} /></Suspense>;
}

async function NewInterview({ searchParams }: Props) {
  const { item } = await searchParams;
  const selected = typeof item === "string" ? item : "";
  const user = await requireInterviewUser(selected ? `/interviews/new?item=${encodeURIComponent(selected)}` : "/interviews/new");
  const [topics, balance, open] = await Promise.all([
    listInterviewTopics(user.id), getCreditBalance(user.id), openInterview(user.id),
  ]);
  const available = Boolean(getInterviewProvider());
  const selectedItem = topics.some(({ id }) => id === selected) ? selected : "";

  return (
    <>
      <BackLink href="/interviews">Back to interviews</BackLink>
      <div className="mt-6 w-full max-w-[640px]">
        <h1 className="text-4xl font-bold tracking-tight text-ink">New interview</h1>
        <p className="mt-3 text-ink-2">{available ? interviewCreditLine(balance, user.timezone) : VAPI_UNAVAILABLE}</p>
        {open ? (
          <p className="mt-5 rounded-paper bg-paper p-5 text-ink-2">
            You already have an interview open. <Link className="quiet-link" href={`/interviews/${open.id}`}>View current interview</Link>
          </p>
        ) : available && balance.interviews.left > 0 ? (
          <>
            {selected && !selectedItem ? <p className="mt-3 text-ink-2">That roadmap item is no longer available. Choose another topic below.</p> : null}
            <NewInterviewForm
              topics={topics.map(({ id, libraryModule }) => ({ id, title: libraryModule.title }))}
              selectedItem={selectedItem}
              lengths={INTERVIEW_LENGTHS.filter((length) => length <= PLAN_LIMITS[balance.plan].interviewMaxMinutes)}
            />
          </>
        ) : null}
      </div>
    </>
  );
}
