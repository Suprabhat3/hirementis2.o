import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppHeader } from "@/components/app/app-header";
import { RecentFeedback } from "@/components/feedback/recent-feedback";
import { StatsStrip } from "@/components/gamification/stats-strip";
import { InterviewSuggestion } from "@/components/interview/interview-suggestion";
import { getInterviewProvider } from "@/lib/interview-provider";
import { readSession } from "@/modules/auth/session";
import { creditsSummary } from "@/modules/credits/format";
import { getCreditBalance } from "@/modules/credits/service";
import { recentFeedback } from "@/modules/feedback/queries";
import { loadStats } from "@/modules/gamification/queries";
import { loadActiveGoal } from "@/modules/goals/queries";
import { interviewCreditLine, suggestedInterview } from "@/modules/interviews/queries";
import { loadTodayView } from "@/modules/learning/queries";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";
import { loadProfileSummary } from "@/modules/profile/queries";
import { loadRoadmapSummary } from "@/modules/roadmap/queries";

import { ProfileSummaryView } from "./profile-summary";
import { TodayTasks } from "./today-tasks";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * The dashboard (docs/PHASE_6_PLAN.md § 5.1): XP, level and streak, today's
 * tasks, the goal and its roadmap with credits, then what onboarding saved.
 * src/proxy.ts guards this route.
 */
export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1120px] flex-col px-4 sm:px-6">
      <AppHeader />
      <main className="flex flex-1 flex-col pt-12 pb-20 sm:pt-14">
        <Suspense fallback={<DashboardFallback />}>
          <Dashboard searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

function DashboardFallback() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-8">
      <div className="h-12 w-72 max-w-full rounded-full bg-sunken" />
      <div className="h-32 rounded-card bg-sunken" />
      <div className="grid gap-8 lg:grid-cols-[340px_1fr] lg:gap-10">
        <div className="h-72 rounded-card bg-sunken" />
        <div className="h-96 rounded-paper bg-sunken" />
      </div>
    </div>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  const session = await readSession(new Headers(await headers()));
  if (!session) redirect("/sign-in?next=/dashboard");

  // New accounts set up their profile first. The hero's ?role= rides along.
  if (session.user.onboardingStep < ONBOARDING_COMPLETE) {
    const { role } = await searchParams;
    const targetRole = typeof role === "string" ? role.trim().slice(0, 80) : null;
    redirect(targetRole ? `/onboarding?role=${encodeURIComponent(targetRole)}` : "/onboarding");
  }

  const userId = session.user.id;
  const [user, goal, balance, roadmap, stats, suggestion, feedback] = await Promise.all([
    loadProfileSummary(userId),
    loadActiveGoal(userId),
    getCreditBalance(userId),
    loadRoadmapSummary(userId),
    loadStats(userId),
    getInterviewProvider() ? suggestedInterview(userId) : null,
    recentFeedback(userId),
  ]);
  const learning = roadmap?.status === "ACTIVE";
  const today = learning ? await loadTodayView(userId, roadmap.id) : null;
  const firstName = user.name.split(" ")[0];

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="text-[clamp(2rem,4vw,3rem)] leading-[1.02] font-bold tracking-[-0.03em] text-ink">
          {firstName ? `Hi, ${firstName}.` : "Your profile"}
        </h1>
        <p className="mt-3 max-w-[60ch] text-[17px] text-ink-2">
          {roadmap?.status === "ACTIVE"
            ? "Your roadmap is ready. It was planned from your goal and everything below, so keep your profile current."
            : goal
              ? "Your goal is set. Your roadmap is planned from it and everything below, so keep your profile current."
              : "This is everything saved in your profile. Your roadmap will be built from it, so keep it current."}
        </p>
      </div>
      {learning || stats.totalXp ? <StatsStrip stats={stats} /> : null}
      {today ? <TodayTasks today={today} /> : null}
      {suggestion ? <InterviewSuggestion itemId={suggestion.id} title={suggestion.libraryModule.title}
        creditLine={interviewCreditLine(balance, user.timezone)} canStart={balance.interviews.left > 0} suggested /> : null}
      {feedback ? <RecentFeedback feedback={feedback} timeZone={user.timezone} /> : null}
      <Link href="/interviews" className="quiet-link self-start">Mock interviews</Link>
      <ProfileSummaryView user={user} goal={goal} roadmap={roadmap} credits={creditsSummary(balance, user.timezone)} />
    </div>
  );
}
