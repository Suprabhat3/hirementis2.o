import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppShell, HEADLINE, LoadingNote } from "@/components/app/app-shell";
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

import { DashboardRail, ProfileSheet } from "./profile-summary";
import { TodayTasks } from "./today-tasks";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * The dashboard (docs/PHASE_6_PLAN.md § 5.1). From 980px it is two columns:
 * - top: the greeting, with streak, level and XP beside it;
 * - left: what to do now (today's tasks, a suggested interview, the latest
 *   report), then the profile sheet;
 * - right: a rail with the goal and the roadmap's stone.
 * On phones the order is greeting, stats, now, rail, profile.
 * src/proxy.ts guards this route.
 */
export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <AppShell>
      <Suspense fallback={<DashboardFallback />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

function DashboardFallback() {
  return (
    <div className="flex flex-col gap-10">
      <LoadingNote>Loading your dashboard…</LoadingNote>
      <div aria-hidden="true" className="grid gap-6 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <div className="h-24 rounded-card bg-sunken" />
        <div className="h-24 rounded-card bg-sunken" />
      </div>
      <div aria-hidden="true" className="grid gap-10 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <div className="h-96 rounded-paper bg-sunken" />
        <div className="h-72 rounded-card bg-sunken" />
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
  const showStats = learning || stats.totalXp > 0;
  const hasNow = Boolean(today || suggestion || feedback);

  return (
    <div className="flex flex-col gap-10">
      <div className={`grid items-end gap-6 ${showStats ? "min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,400px)] min-[980px]:gap-10" : ""}`}>
        <div>
          <h1 className={HEADLINE}>{firstName ? `Hi, ${firstName}.` : "Your profile"}</h1>
          <p className="mt-3 max-w-[60ch] text-strong text-ink-2">
            {roadmap?.status === "ACTIVE"
              ? "Your roadmap is ready. It was planned from your goal and your profile, so keep your profile current."
              : goal
                ? "Your goal is set. Your roadmap is planned from it and your profile, so keep your profile current."
                : "This is everything saved in your profile. Your roadmap will be built from it, so keep it current."}
          </p>
        </div>
        {showStats ? <StatsStrip stats={stats} /> : null}
      </div>

      {/* Areas keep a sensible phone order while the rail spans both rows on wide screens. */}
      <div
        className={`grid items-start gap-10 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,340px)] min-[980px]:grid-rows-[auto_1fr] min-[980px]:gap-x-12 ${
          hasNow
            ? "[grid-template-areas:'now'_'rail'_'profile'] min-[980px]:[grid-template-areas:'now_rail'_'profile_rail']"
            : "[grid-template-areas:'rail'_'profile'] min-[980px]:[grid-template-areas:'profile_rail'_'profile_rail']"
        }`}
      >
        {hasNow ? (
          <div className="flex min-w-0 flex-col gap-8 [grid-area:now]">
            {today ? <TodayTasks today={today} /> : null}
            {suggestion ? (
              <InterviewSuggestion
                itemId={suggestion.id}
                title={suggestion.libraryModule.title}
                creditLine={interviewCreditLine(balance, user.timezone)}
                canStart={balance.interviews.left > 0}
                suggested
              />
            ) : null}
            {feedback ? <RecentFeedback feedback={feedback} timeZone={user.timezone} /> : null}
          </div>
        ) : null}
        <aside aria-label="Your goal and roadmap" className="min-w-0 [grid-area:rail]">
          <DashboardRail user={user} goal={goal} roadmap={roadmap} credits={creditsSummary(balance, user.timezone)} />
        </aside>
        <div className="min-w-0 [grid-area:profile]">
          <ProfileSheet user={user} />
        </div>
      </div>
    </div>
  );
}
