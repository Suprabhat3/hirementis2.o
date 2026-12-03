import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AccountMenu } from "@/components/account/account-menu";
import { Logo } from "@/components/brand/logo";
import { readSession } from "@/modules/auth/session";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";
import { loadProfileSummary } from "@/modules/profile/queries";

import { ProfileSummaryView } from "./profile-summary";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * For now the dashboard shows what onboarding saved. The path (Phase 3) and
 * the rest of the dashboard come later. src/proxy.ts guards this route.
 */
export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1120px] flex-col px-4 sm:px-6">
      <header className="flex items-center justify-between gap-4 pt-6 sm:pt-8">
        <Logo height={28} collapse />
        <Suspense fallback={<div className="size-12" aria-hidden="true" />}>
          <HeaderAccount />
        </Suspense>
      </header>
      <main className="flex flex-1 flex-col pt-12 pb-20 sm:pt-14">
        <Suspense fallback={<DashboardFallback />}>
          <Dashboard searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function HeaderAccount() {
  const session = await readSession(new Headers(await headers()));
  if (!session) return null;
  return (
    <AccountMenu
      name={session.user.name}
      email={session.user.email}
      image={session.user.image ?? null}
      onboarded={session.user.onboardingStep >= ONBOARDING_COMPLETE}
    />
  );
}

function DashboardFallback() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-8">
      <div className="h-12 w-72 max-w-full rounded-full bg-sunken" />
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

  const user = await loadProfileSummary(session.user.id);
  const firstName = user.name.split(" ")[0];

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="text-[clamp(2rem,4vw,3rem)] leading-[1.02] font-bold tracking-[-0.03em] text-ink">
          {firstName ? `Hi, ${firstName}.` : "Your profile"}
        </h1>
        <p className="mt-3 max-w-[60ch] text-[17px] text-ink-2">
          This is everything saved in your profile. Your path will be built from it, so keep it current.
        </p>
      </div>
      <ProfileSummaryView user={user} />
    </div>
  );
}
