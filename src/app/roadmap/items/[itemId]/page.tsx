import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Alert02Icon } from "@hugeicons/core-free-icons";

import { ActionForm } from "@/components/learning/action-form";
import { InterviewSuggestion } from "@/components/interview/interview-suggestion";
import { ItemAnnouncer } from "@/components/learning/item-announcer";
import { Illustration } from "@/components/art/illustration";
import type { ArtName } from "@/components/art/manifest";
import { Icon } from "@/components/ui/icon";
import { ItemFacts, ItemHeader } from "@/components/learning/item-header";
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

  // Two columns from 980px: the work on the left (measure kept for reading),
  // the item's overview and side actions in a rail on the right.
  return (
    <div className="mt-6 grid items-start gap-10 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,320px)] min-[980px]:gap-12">
      <div className="flex min-w-0 flex-col gap-8">
        <ItemAnnouncer state={announcementState} followUpCount={item.tasks.filter((task) => task.reason && !task.required).length} />
        <ItemHeader item={item} />
        {!active && item.roadmapStatus !== "COMPLETED" ? (
          <p className="rounded-well bg-sunken px-4 py-3 text-ink-2">This roadmap is read-only.</p>
        ) : null}
        <ItemBody item={item} />
        {item.waitingForFollowUps ? <AutoRefresh giveUpMs={60_000} stalledMessage={null} /> : null}
      </div>
      <aside aria-label="About this item" className="flex flex-col gap-6 min-[980px]:sticky min-[980px]:top-8">
        <ItemFacts item={item} />
        {canSkip ? (
          <ActionForm action={skipItem.bind(null, item.id)} label="Skip optional item" pendingLabel="Skipping…" />
        ) : null}
        {interviewTopic && balance ? <InterviewSuggestion itemId={item.id} title={interviewTopic.libraryModule.title}
          creditLine={interviewCreditLine(balance, session.user.timezone)} canStart={balance.interviews.left > 0} compact /> : null}
      </aside>
    </div>
  );
}

function ItemBody({ item }: { item: ItemView }) {
  if (item.status === "LOCKED") {
    return (
      <StateBlock art="item-locked" title="Waiting on earlier items">
        <p className="text-ui text-ink-2">This item opens when these are done:</p>
        {item.waitingOn.length ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2 marker:text-ink-3">
            {item.waitingOn.map((entry) => (
              <li key={entry.id}><Link className="quiet-link wrap-anywhere" href={`/roadmap/items/${entry.id}`}>{entry.title}</Link></li>
            ))}
          </ul>
        ) : null}
      </StateBlock>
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
      <StateBlock art="state-error" title={limited ? "You’ve reached today’s preparation limit" : "We couldn’t get this item ready"}>
        <p className="flex items-start gap-2 rounded-well border-2 border-copper bg-copper-wash px-4 py-3 text-ui text-copper-ink">
          <Icon icon={Alert02Icon} size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          {limited ? "Come back tomorrow and retry to prepare your tasks." : "Retry to prepare the tasks for this item."}
        </p>
        <div className="mt-4">{retry}</div>
      </StateBlock>
    );
  }

  const requestedAt = item.prepareRequestedAt?.getTime();
  return (
    <StateBlock art="loading-stones" title="Getting this ready" id="preparing-item">
      <p className="text-ink-2">We’re preparing the lessons and tasks for this item. You can leave this page while they’re being prepared.</p>
      {item.canRetryStalePreparation ? <div className="mt-4">{retry}</div> : null}
      <AutoRefresh
        key={requestedAt}
        giveUpMs={PREPARE_RETRY_MS + 4_000}
        stalledMessage="Preparation is taking longer than usual. Refresh to check again."
      />
    </StateBlock>
  );
}

/**
 * A state of the item with its illustration beside it, straight on the ground
 * (no card, so its pine button isn't clay inside clay).
 */
function StateBlock({ art, title, id, children }: { art: ArtName; title: string; id?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col items-start gap-5 border-t border-line pt-6 sm:flex-row">
      <Illustration name={art} className="w-36 shrink-0" />
      <div className="flex min-w-0 flex-col items-start">
        <h2 id={id} className="text-heading font-bold text-ink">{title}</h2>
        <div className="mt-2 w-full">{children}</div>
      </div>
    </section>
  );
}
