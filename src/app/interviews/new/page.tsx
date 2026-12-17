import Link from "next/link";
import { Suspense } from "react";

import { HEADLINE } from "@/components/app/app-shell";
import { HowItWorks, InterviewColumns, InterviewTips } from "@/components/interview/interview-rail";
import { BackLink, LearningFallback } from "@/components/learning/learning-shell";
import { getInterviewProvider } from "@/lib/interview-provider";
import { PLAN_LIMITS } from "@/modules/credits/plans";
import { getCreditBalance } from "@/modules/credits/service";
import { loadActiveJob } from "@/modules/jobs/queries";
import { INTERVIEW_LENGTHS, INTERVIEW_TYPES, type PracticeType, VAPI_UNAVAILABLE } from "@/modules/interviews/config";
import { interviewCreditLine, listInterviewTopics, openInterview, requireInterviewUser } from "@/modules/interviews/queries";

import { NewInterviewForm } from "./new-interview-form";

type Param = string | string[] | undefined;
/**
 * ?item= picks a roadmap item; ?type=, ?topic= and ?minutes= prefill a retake (docs/PHASE_8_PLAN.md § 1).
 * ?type=COMPANY opens job-specific practice for the active goal's job description (§ 5.11).
 */
type Props = { searchParams: Promise<{ item?: Param; type?: Param; topic?: Param; minutes?: Param }> };

export default function NewInterviewPage({ searchParams }: Props) {
  return <Suspense fallback={<LearningFallback />}><NewInterview searchParams={searchParams} /></Suspense>;
}

async function NewInterview({ searchParams }: Props) {
  const { item, type, topic, minutes } = await searchParams;
  const selected = typeof item === "string" ? item : "";
  const presetType = INTERVIEW_TYPES.find((option) => option === type) as PracticeType | undefined;
  const presetTopic = typeof topic === "string" ? topic.trim().slice(0, 80) : "";
  const presetMinutes = typeof minutes === "string" ? Number(minutes) : NaN;
  const user = await requireInterviewUser(selected ? `/interviews/new?item=${encodeURIComponent(selected)}` : "/interviews/new");
  const [topics, balance, open, job] = await Promise.all([
    listInterviewTopics(user.id), getCreditBalance(user.id), openInterview(user.id), loadActiveJob(user.id),
  ]);
  const available = Boolean(getInterviewProvider());
  const selectedItem = topics.some(({ id }) => id === selected) ? selected : "";

  return (
    <>
      <BackLink href="/interviews">Back to interviews</BackLink>
      <InterviewColumns railLabel="About mock interviews" rail={<><HowItWorks /><InterviewTips /></>}>
        <div>
          <h1 className={HEADLINE}>New interview</h1>
          <p className="mt-3 text-strong text-ink-2">{available ? interviewCreditLine(balance, user.timezone) : VAPI_UNAVAILABLE}</p>
          {open ? (
            <p className="mt-5 rounded-paper bg-paper p-5 text-ink-2">
              You already have an interview open. <Link className="quiet-link" href={`/interviews/${open.id}`}>View current interview</Link>
            </p>
          ) : available && balance.interviews.left > 0 ? (
            <>
              {selected && !selectedItem ? <p className="mt-3 text-ink-2">That roadmap item is no longer available. Choose another topic below.</p> : null}
              {presetType === "COMPANY" && !job ? (
                <p className="mt-3 text-ink-2">
                  Job-specific practice needs a job description on your goal. <Link className="quiet-link" href="/roadmap/new?from=job">Add one</Link>, or choose another type below.
                </p>
              ) : null}
              <NewInterviewForm
                topics={topics.map(({ id, libraryModule }) => ({ id, title: libraryModule.title }))}
                selectedItem={selectedItem}
                presetType={presetType === "COMPANY" && !job ? undefined : presetType}
                job={job ? { label: job.label, skills: job.job.skills.filter((skill) => skill.importance !== "PREFERRED").map((skill) => skill.name).slice(0, 6) } : null}
                presetTopic={presetTopic}
                presetMinutes={presetMinutes}
                lengths={INTERVIEW_LENGTHS.filter((length) => length <= PLAN_LIMITS[balance.plan].interviewMaxMinutes)}
              />
            </>
          ) : null}
        </div>
      </InterviewColumns>
    </>
  );
}
