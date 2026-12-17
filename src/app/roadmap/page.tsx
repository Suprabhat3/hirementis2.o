import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Alert02Icon, ArrowRight02Icon, Loading03Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";

import { AppShell, HEADLINE, LoadingNote } from "@/components/app/app-shell";
import { Illustration } from "@/components/art/illustration";
import { JobFit } from "@/components/jobs/job-fit";
import { AutoRefresh } from "@/components/roadmap/auto-refresh";
import { hoursText, targetDateText, weeklyHoursText } from "@/components/roadmap/labels";
import { RebuildRoadmap } from "@/components/roadmap/rebuild-roadmap";
import { StudyPlanner } from "@/components/roadmap/study-planner";
import { buildSchedule } from "@/modules/roadmap/schedule";
import { localDay } from "@/modules/gamification/streak";
import { RoadmapStatusAnnouncer, type RoadmapPhase } from "@/components/roadmap/status-announcer";
import { Icon } from "@/components/ui/icon";
import { getDatabase } from "@/lib/db";
import { getInterviewProvider } from "@/lib/interview-provider";
import { readSession } from "@/modules/auth/session";
import { formatResetDate } from "@/modules/credits/format";
import { getCreditBalance } from "@/modules/credits/service";
import { loadActiveJob, type ActiveJob } from "@/modules/jobs/queries";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";
import { loadRoadmapView } from "@/modules/roadmap/queries";
import type { RoadmapView } from "@/modules/roadmap/types";

export const metadata: Metadata = { title: "My roadmap", robots: { index: false } };

/**
 * The roadmap (IMPLEMENTATION_PLAN.md § 5.6). Three states:
 * - planning: the job is running; the page refreshes itself until it's done;
 * - failed: what went wrong, the credit is back, try again;
 * - active: phases and items, what was left out, time fit, and rebuild.
 * While a rebuild plans, the current roadmap stays usable with a notice.
 * src/proxy.ts guards this route.
 */
export default function RoadmapPage() {
  return (
    <AppShell>
      <Suspense fallback={<PageFallback />}>
        <Roadmap />
      </Suspense>
    </AppShell>
  );
}

function PageFallback() {
  return (
    <div className="flex flex-col gap-8">
      <LoadingNote>Loading your roadmap…</LoadingNote>
      <div aria-hidden="true" className="h-12 w-96 max-w-full rounded-full bg-sunken" />
      <div aria-hidden="true" className="grid items-start gap-10 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <div className="flex flex-col gap-4">
          <div className="h-40 rounded-paper bg-sunken" />
          <div className="h-40 rounded-paper bg-sunken" />
        </div>
        <div className="h-72 rounded-card bg-sunken" />
      </div>
    </div>
  );
}

async function Roadmap() {
  const session = await readSession(new Headers(await headers()));
  if (!session) redirect("/sign-in?next=/roadmap");
  if (session.user.onboardingStep < ONBOARDING_COMPLETE) redirect("/onboarding");
  const userId = session.user.id;

  const view = await loadRoadmapView(userId);
  if (!view) redirect("/roadmap/new");

  // The announcer comes first in every state, so it stays mounted while
  // router.refresh() swaps the rest, and can say what changed.
  const phase = phaseOf(view);
  if (phase === "planning" || phase === "failed") {
    return (
      <>
        <RoadmapStatusAnnouncer phase={phase} />
        {phase === "planning" ? <Planning /> : <Failed reason={view.failureReason} />}
      </>
    );
  }

  const [balance, user, activeJob] = await Promise.all([
    getCreditBalance(userId),
    getDatabase().user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } }),
    loadActiveJob(userId),
  ]);
  const nextCreditOn = balance.roadmaps.left === 0 ? formatResetDate(balance.window.end, user.timezone) : null;
  // Only the job this roadmap was planned for.
  const job = activeJob?.goalId === view.goal.id ? activeJob : null;
  const interviewHref = getInterviewProvider() && balance.interviews.left > 0 ? "/interviews/new?type=COMPANY" : null;

  return (
    <>
      <RoadmapStatusAnnouncer phase={phase} />
      <ActiveRoadmap timezone={user.timezone} view={view} nextCreditOn={nextCreditOn} job={job} interviewHref={interviewHref} />
    </>
  );
}

function phaseOf(view: RoadmapView): RoadmapPhase {
  if (view.status === "PLANNING" && !view.rebuilding) return "planning";
  if (view.status === "FAILED") return "failed";
  if (view.rebuilding) return "rebuilding";
  return view.failureReason ? "rebuild-failed" : "ready";
}

const PLANNING_STEPS = [
  "Reading your profile, your goal and your quick-check answers",
  "Working out what you already know and where the gaps are",
  "Choosing modules from the library, and writing new ones where nothing fits",
  "Putting them in order and sizing the plan to your week",
];

function Planning() {
  return (
    <div className="grid items-center gap-10 min-[980px]:grid-cols-[minmax(0,640px)_minmax(0,1fr)] min-[980px]:gap-14">
      <div className="flex flex-col gap-8">
        <div>
          <h1 className={HEADLINE}>Planning your roadmap</h1>
          <p className="mt-3 max-w-[60ch] text-strong text-ink-2">
            This usually takes under a minute. You can leave this page; planning carries on, and your roadmap will be here
            when you come back.
          </p>
        </div>
        <section
          aria-labelledby="planning-steps"
          className="rounded-card bg-raised p-6 shadow-clay-2 sm:p-8 forced-colors:border forced-colors:border-[CanvasText]"
        >
          <div className="flex items-center gap-3">
            <Icon icon={Loading03Icon} size={22} className="shrink-0 text-pine motion-safe:animate-spin" aria-hidden="true" />
            <h2 id="planning-steps" className="text-lede leading-tight font-bold text-ink">
              What we’re doing
            </h2>
          </div>
          <ul className="mt-4 flex list-disc flex-col gap-2 pl-5 text-body leading-relaxed text-ink-2 marker:text-ink-3">
            {PLANNING_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </section>
        <AutoRefresh />
      </div>
      <Illustration name="roadmap-planning" className="mx-auto hidden max-w-[360px] min-[980px]:block" />
    </div>
  );
}

function Failed({ reason }: { reason: string | null }) {
  return (
    <div className="grid items-center gap-10 min-[980px]:grid-cols-[minmax(0,640px)_minmax(0,1fr)] min-[980px]:gap-14">
      <div className="flex flex-col gap-6">
        <h1 className={HEADLINE}>We couldn’t plan your roadmap</h1>
        <div className="flex items-start gap-3 rounded-well border-2 border-copper bg-copper-wash px-4 py-3 text-body leading-snug text-copper-ink">
          <Icon icon={Alert02Icon} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{reason ?? "Something went wrong on our side while planning."}</p>
            <p className="mt-1">Your roadmap credit was given back.</p>
          </div>
        </div>
        <p className="text-strong text-ink-2">Trying again usually works. Your goal and quick-check answers are kept.</p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link href="/roadmap/new/check" className="btn btn-pine">
            Try again
            <Icon icon={ArrowRight02Icon} aria-hidden="true" />
          </Link>
          <Link href="/roadmap/new" className="quiet-link inline-flex min-h-11 items-center gap-1.5 self-start text-ui sm:self-auto">
            <Icon icon={PencilEdit02Icon} size={18} aria-hidden="true" />
            Change goal
          </Link>
        </div>
      </div>
      <Illustration name="state-error" className="mx-auto hidden max-w-[280px] min-[980px]:block" />
    </div>
  );
}

function ActiveRoadmap({ view, nextCreditOn, job, interviewHref, timezone }: {
  timezone: string;
  view: RoadmapView; nextCreditOn: string | null; job: ActiveJob | null; interviewHref: string | null;
}) {
  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-5">
        <div>
          <h1 className={`${HEADLINE} break-words`}>{view.title}</h1>
          {view.status === "COMPLETED" ? (
            <p className="mt-2 font-semibold text-pine-ink">Roadmap completed</p>
          ) : null}
          {view.summary ? <details className="mt-2 max-w-[64ch] text-ink-2">
            <summary className="cursor-pointer py-2 font-semibold text-pine-ink">About this plan</summary>
            <p>{view.summary}</p>
          </details> : null}
        </div>
        {view.rebuilding ? (
          <div className="flex max-w-[720px] flex-col gap-3">
            <p className="flex items-start gap-2.5 rounded-well bg-mint-wash px-4 py-3 text-ui leading-snug font-medium text-pine-ink">
              <Icon icon={Loading03Icon} className="mt-px shrink-0 motion-safe:animate-spin" aria-hidden="true" />
              We’re rebuilding your roadmap. You can keep using this one until the new one is ready.
            </p>
            <AutoRefresh />
          </div>
        ) : view.failureReason ? (
          <p className="flex max-w-[720px] items-start gap-2.5 rounded-well border-2 border-copper bg-copper-wash px-4 py-3 text-ui leading-snug text-copper-ink">
            <Icon icon={Alert02Icon} className="mt-px shrink-0" aria-hidden="true" />
            <span>
              <span className="font-semibold">Your last rebuild didn’t work.</span> {view.failureReason} Your roadmap credit was
              given back, and this roadmap is unchanged.
            </span>
          </p>
        ) : null}
      </div>

      <div className="grid items-start gap-10 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,340px)] min-[980px]:gap-12">
        <div className="flex min-w-0 flex-col gap-14">
          {view.phases.length ? (
            <StudyPlanner key={view.id} phases={view.phases} schedule={buildSchedule(view, (date) => localDay(date, timezone), new Date())} />
          ) : (
            <p className="text-strong text-ink-2">This roadmap has no modules yet.</p>
          )}
          <LeftOut skipped={view.plan?.skipped ?? []} />
          <Rebuild view={view} nextCreditOn={nextCreditOn} />
        </div>
        <aside className="flex flex-col gap-6" aria-label={job ? "Your goal, time and job match" : "Your goal and time"}>
          <GoalCard view={view} fromJob={Boolean(job)} />
          {job ? <JobFit job={job} interviewHref={interviewHref} /> : null}
        </aside>
      </div>
    </div>
  );
}

function GoalCard({ view, fromJob }: { view: RoadmapView; fromJob: boolean }) {
  const { goal } = view;
  const fit = view.plan?.fit;
  const date = targetDateText(goal.targetDate);
  const facts = [
    { term: "Each week", value: goal.hoursPerWeek ? weeklyHoursText(goal.hoursPerWeek) : "Not set" },
    { term: "Target date", value: date ?? "No date set" },
    ...(fit
      ? [
          { term: "Estimated work", value: `About ${hoursText(fit.estimatedHours)}` },
          { term: "Time you have", value: fit.availableHours != null ? `About ${hoursText(fit.availableHours)}` : "No deadline to fit" },
        ]
      : []),
  ];

  return (
    <section
      aria-labelledby="goal-title"
      className="rounded-card bg-raised p-6 shadow-clay-2 sm:p-7 forced-colors:border forced-colors:border-[CanvasText]"
    >
      <h2 id="goal-title" className="text-[clamp(1.375rem,2.2vw,1.625rem)] leading-[1.15] font-bold tracking-[-0.02em] break-words text-ink">
        <span className="sr-only">Your goal: </span>
        {goal.targetRole}
      </h2>
      <p className="mt-1.5 text-ui text-ink-2">{fromJob ? "Your goal, from a job description" : "Your goal"}</p>
      <dl className="mt-5 flex flex-col">
        {facts.map((fact) => (
          <div key={fact.term} className="flex items-baseline justify-between gap-4 border-t border-line py-3">
            <dt className="text-ui text-ink-2">{fact.term}</dt>
            <dd className="text-right text-ui font-semibold text-ink tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>
      {fit ? (
        fit.fits === false ? (
          <p className="mt-2 rounded-well bg-copper-wash px-4 py-3 text-ui leading-snug text-copper-ink">
            <span className="font-semibold">This needs more time than you have.</span> {fit.note} Items marked Optional are
            the ones to leave out first.
          </p>
        ) : (
          <p className="mt-2 text-ui leading-snug text-ink-2">{fit.note}</p>
        )
      ) : null}
    </section>
  );
}

function LeftOut({ skipped }: { skipped: { topic: string; reason: string }[] }) {
  if (!skipped.length) return null;
  return (
    <section aria-labelledby="left-out">
      <h2 id="left-out" className="text-[clamp(1.375rem,2.4vw,1.75rem)] leading-tight font-bold tracking-[-0.02em] text-ink">
        What we left out
      </h2>
      <p className="mt-2 max-w-[64ch] text-body text-ink-2">
        A general roadmap for this role would include these. Your profile, your answers and the modules you’ve already finished show you don’t need them.
      </p>
      <ul className="mt-4 flex flex-col">
        {skipped.map((entry) => (
          <li key={entry.topic} className="border-t border-line py-3.5">
            <p className="font-semibold break-words text-ink">{entry.topic}</p>
            <p className="mt-0.5 max-w-[68ch] text-ui leading-relaxed text-ink-2">{entry.reason}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Rebuild({ view, nextCreditOn }: { view: RoadmapView; nextCreditOn: string | null }) {
  return (
    <section aria-labelledby="rebuild-title" className="border-t border-line pt-8">
      <h2 id="rebuild-title" className="text-heading leading-tight font-bold tracking-[-0.01em] text-ink">
        Rebuild my roadmap
      </h2>
      <p className="mt-2 max-w-[64ch] text-body leading-relaxed text-ink-2">
        If your profile has changed a lot, say a new job or a finished course, a rebuild re-plans the work you haven’t finished
        from your profile as it is now. Modules you’ve finished stay done. It uses 1 roadmap credit.
      </p>
      <div className="mt-4">
        {view.rebuilding ? (
          <p className="text-ui text-ink-2">A rebuild is already under way.</p>
        ) : view.canRebuild ? (
          <RebuildRoadmap nextCreditOn={nextCreditOn} />
        ) : (
          <p className="text-ui text-ink-2">This roadmap can’t be rebuilt right now.</p>
        )}
      </div>
    </section>
  );
}
