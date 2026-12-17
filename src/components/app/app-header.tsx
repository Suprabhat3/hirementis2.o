import { headers } from "next/headers";
import { Suspense } from "react";

import { AccountMenu } from "@/components/account/account-menu";
import { Logo } from "@/components/brand/logo";
import { LevelPill, StreakPill } from "@/components/gamification/pills";
import { ResumeMenu } from "@/components/resume/resume-menu";
import { getDatabase } from "@/lib/db";
import { readSession } from "@/modules/auth/session";
import { loadStats } from "@/modules/gamification/queries";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

import { AppNav } from "./app-nav";
import { TimezoneSync } from "./timezone-sync";

/**
 * The signed-in app's header: logo, the section nav, the Resume menu, streak
 * and level (once there's any XP), and the account menu. Also saves the browser's timezone for
 * streak days. Below 980px the nav drops to its own row under the logo.
 */
export function AppHeader() {
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-1 pt-6 sm:pt-8">
      <Logo height={28} collapse />
      <div className="order-last w-full min-[980px]:order-none min-[980px]:w-auto">
        <AppNav />
      </div>
      <div className="ml-auto">
        <Suspense fallback={<div className="size-12" aria-hidden="true" />}>
          <HeaderAccount />
        </Suspense>
      </div>
    </header>
  );
}

async function HeaderAccount() {
  const session = await readSession(new Headers(await headers()));
  if (!session) return null;
  const onboarded = session.user.onboardingStep >= ONBOARDING_COMPLETE;
  const [stats, latestResume] = onboarded
    ? await Promise.all([
        loadStats(session.user.id),
        getDatabase().resume.findFirst({ where: { userId: session.user.id }, orderBy: { updatedAt: "desc" }, select: { id: true, title: true } }),
      ])
    : [null, null];
  return (
    <div className="flex items-center gap-3">
      <TimezoneSync serverTimezone={session.user.timezone} />
      {/* The resume builder's quick actions (docs/RESUME_BUILDER_PLAN.md § 14.1); in the top row at every width. */}
      {onboarded ? <ResumeMenu latest={latestResume} /> : null}
      {stats && (stats.totalXp || stats.streak) ? (
        // Earned status, not a control: the dashboard link lives in the nav.
        <p className="flex items-center gap-2">
          <span className="sr-only">Your progress: </span>
          <StreakPill streak={stats.streak} compact />
          <span className="hidden sm:inline-flex">
            <LevelPill level={stats.level} compact />
          </span>
        </p>
      ) : null}
      <AccountMenu
        name={session.user.name}
        email={session.user.email}
        image={session.user.image ?? null}
        onboarded={onboarded}
      />
    </div>
  );
}
