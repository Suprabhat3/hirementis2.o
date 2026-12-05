import { headers } from "next/headers";
import { Suspense } from "react";

import Link from "next/link";

import { AccountMenu } from "@/components/account/account-menu";
import { Logo } from "@/components/brand/logo";
import { LevelPill, StreakPill } from "@/components/gamification/pills";
import { readSession } from "@/modules/auth/session";
import { loadStats } from "@/modules/gamification/queries";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

import { TimezoneSync } from "./timezone-sync";

/**
 * The signed-in app's header: logo, streak and level (once there's any XP),
 * and the account menu. Also saves the browser's timezone for streak days.
 * Used by the dashboard and roadmap pages.
 */
export function AppHeader() {
  return (
    <header className="flex items-center justify-between gap-4 pt-6 sm:pt-8">
      <Logo height={28} collapse />
      <Suspense fallback={<div className="size-12" aria-hidden="true" />}>
        <HeaderAccount />
      </Suspense>
    </header>
  );
}

async function HeaderAccount() {
  const session = await readSession(new Headers(await headers()));
  if (!session) return null;
  const onboarded = session.user.onboardingStep >= ONBOARDING_COMPLETE;
  const stats = onboarded ? await loadStats(session.user.id) : null;
  return (
    <div className="flex items-center gap-3">
      <TimezoneSync serverTimezone={session.user.timezone} />
      {stats && (stats.totalXp || stats.streak) ? (
        <Link href="/dashboard" className="flex items-center gap-2 rounded-full">
          <StreakPill streak={stats.streak} compact />
          <span className="hidden sm:inline-flex"><LevelPill level={stats.level} compact /></span>
        </Link>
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
