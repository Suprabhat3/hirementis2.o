import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { ActionForm } from "@/components/learning/action-form";
import { InterviewSuggestion } from "@/components/interview/interview-suggestion";
import { ItemAnnouncer } from "@/components/learning/item-announcer";
import { ItemHeader } from "@/components/learning/item-header";
import { BackLink, LearningFallback, LearningShell } from "@/components/learning/learning-shell";
import { TaskList } from "@/components/learning/task-list";
import { AutoRefresh } from "@/components/roadmap/auto-refresh";
import { getDatabase } from "@/lib/db";
import { getInterviewProvider } from "@/lib/interview-provider";
import { readSession } from "@/modules/auth/session";
import { getCreditBalance } from "@/modules/credits/service";
import { findInterviewTopic, interviewCreditLine } from "@/modules/interviews/queries";
import { PREPARE_RETRY_MS } from "@/modules/learning/config";
import { retryPrepare, skipItem, startItem } from "@/modules/learning/item-actions";
import { loadItemView } from "@/modules/learning/queries";
import type { ItemView } from "@/modules/learning/types";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

export const metadata: Metadata = { title: "Roadmap item", robots: { index: false } };

type Params = Promise<{ itemId: string }>;

export default function ItemPage({ params }: { params: Params }) {
  return (
    <LearningShell>
      <BackLink href="/roadmap">Back to roadmap</BackLink>
      <Suspense fallback={<LearningFallback />}>
        <ItemDetails params={params} />
      </Suspense>
    </LearningShell>
  );
}

async function ItemDetails({ params }: { params: Params }) {
  const { itemId } = await params;
  const session = await readSession(new Headers(await headers()));
  if (!session?.user.emailVerified) redirect(`/sign-in?next=${encodeURIComponent(`/roadmap/items/${itemId}`)}`);
  if (session.user.onboardingStep < ONBOARDING_COMPLETE) redirect("/onboarding");
  const item = await loadItemView(session.user.id, itemId);
  if (!item) notFound();

  const active = item.roadmapStatus === "ACTIVE";
  const interviewTopic = item.status === "COMPLETED" && getInterviewProvider()
    ? await findInterviewTopic(getDatabase(), session.user.id, item.id) : null;
  const balance = interviewTopic ? await getCreditBalance(session.user.id) : null;
  const canSkip = item.optional && active && (item.status === "AVAILABLE" || item.status === "IN_PROGRESS");
  const announcementState = item.status === "COMPLETED" || item.status === "SKIPPED"
    ? item.status
    : item.status === "IN_PROGRESS" && item.prepareStatus !== "IDLE" ? item.prepareStatus : null;

  return (
    <div className="mt-6 flex w-full max-w-[760px] flex-col gap-8">
      <ItemAnnouncer state={announcementState} followUpCount={item.tasks.filter((task) => task.reason && !task.required).length} />
      <ItemHeader item={item} />
      {!active && item.roadmapStatus !== "COMPLETED" ? (
        <p className="rounded-well bg-sunken px-4 py-3 text-ink-2">This roadmap is read-only.</p>
      ) : null}
      <ItemBody item={item} />
      {interviewTopic && balance ? <InterviewSuggestion itemId={item.id} title={interviewTopic.libraryModule.title}
        creditLine={interviewCreditLine(balance, session.user.timezone)} canStart={balance.interviews.left > 0} /> : null}
      {canSkip ? (
        <div className="border-t border-line pt-5">
          <ActionForm action={skipItem.bind(null, item.id)} label="Skip optional item" pendingLabel="Skipping…" />
        </div>
      ) : null}
      {item.waitingForFollowUps ? <AutoRefresh giveUpMs={60_000} stalledMessage={null} /> : null}
    </div>
  );
}

function ItemBody({ item }: { item: ItemView }) {
  if (item.status === "LOCKED") {
    return (
      <section>
        <h2 className="text-xl font-bold text-ink">Waiting on earlier items</h2>
        {item.waitingOn.length ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2 marker:text-ink-3">
            {item.waitingOn.map((entry) => (
              <li key={entry.id}><Link className="quiet-link wrap-anywhere" href={`/roadmap/items/${entry.id}`}>{entry.title}</Link></li>
            ))}
          </ul>
        ) : null}
      </section>
    );
  }

  if (item.status === "COMPLETED" || item.status === "SKIPPED") {
    return item.status === "SKIPPED" && !item.tasks.length ? null : <TaskList item={item} />;
  }

  if (item.roadmapStatus !== "ACTIVE") {
    return item.status === "IN_PROGRESS" && item.tasks.length > 0 ? <TaskList item={item} /> : null;
  }

  if (item.status === "AVAILABLE") {
    return <ActionForm action={startItem.bind(null, item.id)} label="Start this item" pendingLabel="Starting…" primary />;
  }

  if (item.prepareStatus === "READY" && item.tasks.length) return <TaskList item={item} />;

  const retry = (
    <ActionForm action={retryPrepare.bind(null, item.id)} label="Retry preparation" pendingLabel="Retrying…" primary />
  );

  if (item.prepareStatus === "RATE_LIMITED" || item.prepareStatus === "FAILED" || item.prepareStatus === "IDLE") {
    const limited = item.prepareStatus === "RATE_LIMITED";
    return (
      <section className="flex flex-col items-start gap-3 rounded-paper bg-amber-wash p-5 text-amber-ink sm:p-6">
        <h2 className="text-xl font-bold">{limited ? "You’ve reached today’s preparation limit" : "We couldn’t get this item ready"}</h2>
        <p>{limited ? "Come back tomorrow and retry to prepare your tasks." : "Retry to prepare the tasks for this item."}</p>
        {retry}
      </section>
    );
  }

  const requestedAt = item.prepareRequestedAt?.getTime();
  return (
    <section aria-labelledby="preparing-item" className="flex flex-col items-start gap-3 rounded-paper bg-raised p-5 sm:p-6">
      <h2 id="preparing-item" className="text-xl font-bold text-ink">Getting this ready</h2>
      <p className="text-ink-2">We’re preparing the lessons and tasks for this item. You can leave this page while they’re being prepared.</p>
      {item.canRetryStalePreparation ? retry : null}
      <AutoRefresh
        key={requestedAt}
        giveUpMs={PREPARE_RETRY_MS + 4_000}
        stalledMessage="Preparation is taking longer than usual. Refresh to check again."
      />
    </section>
  );
}
